"""
IngestionAgent
--------------
Reads ANY CSV or Excel file and prepares it for the pipeline.

Auto-detects format:
  - CRM/Lead data    (Lead_ID, Income_Class, Assigned_Persona, ...)
  - Unit listing     (price, area, location, ...)
  - Generic / Other  (any other CSV - encodes categoricals, uses all numerics)
"""

import io
import pandas as pd
import numpy as np
from typing import Any


# ── Known format signals ──────────────────────────────────────────────────────
CRM_SIGNALS  = {"lead_id", "client_name", "assigned_persona",
                "income_class", "purchase_motivation", "lead_quality_score"}
UNIT_SIGNALS = {"price", "area", "price_egp", "total_price", "area_sqm",
                "view", "quality", "delivery_year"}

# ── CRM column aliases ────────────────────────────────────────────────────────
CRM_ALIASES = {
    "lead_id":             ["lead_id", "lead", "ref"],
    "unit_bought_id":      ["unit_bought_id", "unit_id", "unit"],
    "client_name":         ["client_name", "name", "full_name", "customer"],
    "age":                 ["age"],
    "job_title":           ["job_title", "job", "occupation", "title", "role"],
    "assigned_persona":    ["assigned_persona", "persona", "segment"],
    "income_class":        ["income_class", "income", "income_level", "salary_class"],
    "purchase_motivation": ["purchase_motivation", "motivation", "reason", "buying_reason"],
    "interests_tags":      ["interests_tags", "interests", "tags"],
    "lead_source":         ["lead_source", "source", "channel", "acquisition_channel"],
    "lead_quality_score":  ["lead_quality_score", "quality_score", "score", "lead_score"],
    "purchase_date":       ["purchase_date", "date", "closed_date", "sale_date"],
    "payment_method":      ["payment_method", "payment", "payment_type"],
}

# ── Unit listing column aliases ───────────────────────────────────────────────
UNIT_ALIASES = {
    "unit_id":       ["unit_id", "id", "unit", "ref", "reference"],
    "location":      ["location", "city", "region", "area_name", "zone"],
    "price":         ["price", "price_egp", "total_price", "asking_price"],
    "area":          ["area", "size", "sqm", "area_sqm", "unit_area"],
    "view":          ["view", "view_type", "facing", "orientation"],
    "quality":       ["quality", "quality_level", "grade", "tier", "finishing"],
    "delivery_year": ["delivery_year", "delivery", "handover", "handover_year"],
    "discount":      ["discount", "discount_pct", "discount_%", "off"],
    "payment_plan":  ["payment_plan", "payment", "installment", "plan"],
    "project_name":  ["project_name", "project", "compound", "development"],
}

# ── Encoding maps for known CRM fields ───────────────────────────────────────
INCOME_SCORES = {
    "middle class": 1, "high salary": 2, "high disposable income": 3,
    "dollar earner": 4, "wealthy asset-based": 5, "ultra high net worth": 6,
}
MOTIVATION_SCORES = {
    "first home / security": 1, "upgrade lifestyle": 2, "lifestyle & freedom": 3,
    "financial growth": 4, "heritage & status": 5, "prestige & exclusivity": 6,
}
SOURCE_SCORES = {
    "billboards": 1, "cold call (telesales)": 1, "telesales": 1,
    "sms campaign": 2, "facebook ads": 2, "instagram": 2,
    "google ads (search)": 3, "direct sales": 3, "personal network": 4,
    "referral": 4, "private broker": 5, "top broker": 5,
    "vip event": 6, "international portal": 6,
}
VIEW_SCORES    = {"sea": 3, "garden": 2, "city": 1, "park": 2, "pool": 2, "other": 1}
QUALITY_SCORES = {"ultra-luxury": 5, "luxury": 4, "premium": 3, "standard": 2, "basic": 1,
                  # Egyptian listings express 'quality' as a Finishing level — map those
                  # too, otherwise every unit collapses to the default 2 (a dead feature).
                  "fully finished": 4, "semi finished": 3, "core & shell": 2, "old finishing": 1}


class IngestionAgent:
    """Layer 1 - Universal Data Engineering & Ingestion."""

    def run(self, file_bytes: bytes, filename: str) -> list[dict[str, Any]]:
        df = self._read_file(file_bytes, filename)
        mode = self._detect_mode(df)
        if mode == "crm":
            df = self._normalise(df, CRM_ALIASES)
            df = self._clean_crm(df)
            df = self._enrich_crm(df)
        elif mode == "units":
            df = self._normalise(df, UNIT_ALIASES)
            df = self._clean_units(df)
            df = self._enrich_units(df)
        else:
            df = self._process_generic(df)
        df["_mode"] = mode
        return df.to_dict(orient="records")

    # ── file reading ──────────────────────────────────────────────────────────

    def _read_file(self, file_bytes: bytes, filename: str) -> pd.DataFrame:
        buf = io.BytesIO(file_bytes)
        ext = filename.rsplit(".", 1)[-1].lower()
        if ext in ("xlsx", "xls"):
            return pd.read_excel(buf)
        for enc in ("utf-8", "latin-1", "cp1252"):
            try:
                buf.seek(0)
                return pd.read_csv(buf, encoding=enc)
            except (UnicodeDecodeError, Exception):
                continue
        buf.seek(0)
        return pd.read_csv(buf, encoding="utf-8", errors="replace")

    def _detect_mode(self, df: pd.DataFrame) -> str:
        cols = {c.lower().strip() for c in df.columns}
        crm_hits  = len(CRM_SIGNALS  & cols)
        unit_hits = len(UNIT_SIGNALS & cols)
        if crm_hits >= 3:
            return "crm"
        if unit_hits >= 2:
            return "units"
        return "generic"

    def _normalise(self, df: pd.DataFrame, aliases: dict) -> pd.DataFrame:
        raw_lower = {c.lower().strip(): c for c in df.columns}
        rename: dict[str, str] = {}
        for canonical, alts in aliases.items():
            for a in alts:
                if a in raw_lower:
                    rename[raw_lower[a]] = canonical
                    break
        df = df.rename(columns=rename)
        for col in aliases:
            if col not in df.columns:
                df[col] = None
        return df

    # ── CRM ───────────────────────────────────────────────────────────────────

    def _clean_crm(self, df: pd.DataFrame) -> pd.DataFrame:
        df["lead_id"] = df["lead_id"].fillna(
            pd.Series([f"L-{i+1:06d}" for i in range(len(df))])
        ).astype(str)
        df["age"] = pd.to_numeric(df["age"], errors="coerce").fillna(35).clip(18, 100).astype(int)
        df["lead_quality_score"] = pd.to_numeric(
            df["lead_quality_score"], errors="coerce"
        ).fillna(50).clip(0, 100).astype(int)
        for col in ("assigned_persona", "income_class", "purchase_motivation",
                    "lead_source", "payment_method", "job_title", "client_name"):
            df[col] = df[col].fillna("Unknown").astype(str).str.strip()
        df["interests_tags"] = df["interests_tags"].fillna("").astype(str)
        return df.reset_index(drop=True)

    def _enrich_crm(self, df: pd.DataFrame) -> pd.DataFrame:
        df["income_score"]     = df["income_class"].str.lower().map(lambda x: INCOME_SCORES.get(x, 2))
        df["motivation_score"] = df["purchase_motivation"].str.lower().map(lambda x: MOTIVATION_SCORES.get(x, 2))
        df["source_score"]     = df["lead_source"].str.lower().map(lambda x: SOURCE_SCORES.get(x, 2))
        df["is_cash"]          = (df["payment_method"].str.lower() == "cash").astype(int)
        df["interest_count"]   = df["interests_tags"].str.split(",").map(
            lambda t: len([x for x in t if x.strip()])
        )
        df["_record_id"] = df["lead_id"]
        df["_label_hint"] = df["assigned_persona"].fillna("")
        return df

    # ── Unit listing ──────────────────────────────────────────────────────────

    def _clean_units(self, df: pd.DataFrame) -> pd.DataFrame:
        df["unit_id"] = df["unit_id"].fillna(
            pd.Series([f"U{i+1:04d}" for i in range(len(df))])
        ).astype(str)
        df["price"] = (
            df["price"].astype(str).str.replace(r"[^\d.]", "", regex=True)
            .replace("", "0").astype(float)
        )
        df = df[df["price"] > 0].copy()
        df["area"] = pd.to_numeric(
            df["area"].astype(str).str.replace(r"[^\d.]", "", regex=True),
            errors="coerce",
        ).fillna(100)
        df["view"]     = df["view"].fillna("other").astype(str).str.lower().str.strip()
        df["quality"]  = df["quality"].fillna("standard").astype(str).str.lower().str.strip()
        df["location"] = df["location"].fillna("Cairo").astype(str).str.strip().str.title()
        df["delivery_year"] = pd.to_numeric(df["delivery_year"], errors="coerce").fillna(2027).astype(int)
        df["discount"] = pd.to_numeric(
            df["discount"].astype(str).str.replace(r"[^\d.]", "", regex=True),
            errors="coerce",
        ).fillna(0).clip(0, 100)
        return df.reset_index(drop=True)

    def _enrich_units(self, df: pd.DataFrame) -> pd.DataFrame:
        df["view_score"]        = df["view"].map(lambda v: VIEW_SCORES.get(v, 1))
        df["quality_score"]     = df["quality"].map(lambda q: QUALITY_SCORES.get(q, 2))
        df["price_per_sqm"]     = (df["price"] / df["area"].replace(0, 1)).round(2)
        df["years_to_delivery"] = (df["delivery_year"] - 2025).clip(0, 10)
        df["is_north_coast"]    = df["location"].str.lower().str.contains(
            "coast|sahel|ras|marina|hacienda", regex=True
        ).astype(int)

        # ── Lifecycle / unsold-inventory signals (the product's whole thesis) ──
        # These columns survive ingestion from the source file when present; we
        # normalise them here so clustering, scoring, insights and the campaign
        # can reason about which stock is unsold and how long it has been stuck.
        status_col = df["Status"] if "Status" in df.columns else pd.Series(["Available"] * len(df))
        df["status"]            = status_col.fillna("Available").astype(str).str.strip()
        df["is_available"]      = (~df["status"].str.lower().eq("sold")).astype(int)
        dom_col = df["Days_On_Market"] if "Days_On_Market" in df.columns else pd.Series([0] * len(df))
        df["days_on_market"]    = pd.to_numeric(dom_col, errors="coerce").fillna(0).clip(0, 5000).astype(int)
        deliv_col = df["Delivery_Status"] if "Delivery_Status" in df.columns else pd.Series([""] * len(df))
        df["is_ready_to_move"]  = deliv_col.astype(str).str.lower().str.contains("ready", na=False).astype(int)

        df["_record_id"] = df["unit_id"]
        df["_label_hint"] = df.get("project_name", pd.Series([""] * len(df))).fillna("")
        return df

    # ── Generic ───────────────────────────────────────────────────────────────

    def _process_generic(self, df: pd.DataFrame) -> pd.DataFrame:
        """Handle any unknown CSV: encode categoricals, keep numerics, generate ID."""
        df = df.copy()
        df.columns = [c.strip() for c in df.columns]

        # Generate record ID
        first_col = df.columns[0]
        df["_record_id"] = df[first_col].astype(str)

        # Separate numeric and categorical columns
        numeric_cols = []
        for col in df.columns:
            if col.startswith("_"):
                continue
            coerced = pd.to_numeric(df[col], errors="coerce")
            if coerced.notna().mean() >= 0.5:  # at least half parseable as number
                df[col] = coerced.fillna(coerced.median() if coerced.notna().any() else 0)
                numeric_cols.append(col)

        cat_cols = [c for c in df.columns if c not in numeric_cols and not c.startswith("_")]

        # Label-encode up to 10 categorical columns
        for col in cat_cols[:10]:
            df[col] = df[col].fillna("Unknown").astype(str).str.strip()
            cats = df[col].value_counts().index.tolist()
            mapping = {v: i + 1 for i, v in enumerate(cats)}
            encoded_col = f"{col}_encoded"
            df[encoded_col] = df[col].map(mapping).fillna(0).astype(int)
            numeric_cols.append(encoded_col)

        # Fill remaining NaN in numeric cols
        for col in numeric_cols:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

        # Store which columns are features for clustering
        df["_feature_cols"] = ",".join(numeric_cols[:15])  # max 15 features

        # Provide a label hint from first categorical col if available
        df["_label_hint"] = df[cat_cols[0]].astype(str) if cat_cols else ""

        return df.reset_index(drop=True)
