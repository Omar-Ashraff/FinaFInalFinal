"""
ClusteringAgent
---------------
Applies K-Means clustering to any record set.
Auto-selects features based on mode (_mode field from IngestionAgent).
Works with CRM, unit listing, or any generic CSV.
"""

import numpy as np
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import silhouette_score, davies_bouldin_score
from typing import Any

CRM_FEATURES  = ["age", "income_score", "motivation_score",
                 "source_score", "lead_quality_score", "is_cash", "interest_count"]
UNIT_FEATURES = ["price_per_sqm", "area", "view_score", "quality_score",
                 "years_to_delivery", "is_north_coast", "discount"]


def _crm_label(income: float, motivation: float, quality: float) -> str:
    if income >= 5:
        return "Elite Tycoon" if motivation >= 5 else "Old Money / Aristocrat"
    if income >= 4:
        return "Global Citizen / Expat"
    if motivation >= 4:
        return "Strategic Investor"
    if income >= 2 and motivation <= 2:
        return "Stability Seeker"
    return "Successful Family"


def _unit_label(psm: float, coast: float, disc: float) -> str:
    if psm >= 25000 and coast >= 0.5:
        return "Luxury Coastal"
    if psm >= 20000:
        return "Ultra-Premium"
    if psm >= 12000 and coast < 0.3:
        return "Premium Cairo"
    if psm >= 7000:
        return "Mid-Market Families"
    if disc >= 5:
        return "Investment Units"
    return "Affordable Starter"


class ClusteringAgent:
    """Layer 2 - Universal Machine Learning Clustering."""

    def run(self, units: list[dict[str, Any]], n_clusters: int | None = None) -> list[dict[str, Any]]:
        if not units:
            raise ValueError("No records to cluster")
        mode = units[0].get("_mode", "units")
        features = self._select_features(units, mode)
        X, valid = self._build_matrix(units, features)
        best_k, labels, sil, dbi = self._find_best_k(X, force_k=n_clusters)
        clusters = self._build_clusters(valid, labels, best_k, sil, dbi, mode, features)
        return self._deduplicate_labels(clusters)

    # ── feature selection ─────────────────────────────────────────────────────

    def _select_features(self, units: list, mode: str) -> list[str]:
        if mode == "crm":
            return [f for f in CRM_FEATURES if f in units[0]]
        if mode == "units":
            return [f for f in UNIT_FEATURES if f in units[0]]
        # Generic: use _feature_cols stored by ingestion agent
        feature_str = units[0].get("_feature_cols", "")
        if feature_str:
            cols = [c for c in feature_str.split(",") if c in units[0]]
            if cols:
                return cols
        # Last resort: find all numeric fields
        sample = units[0]
        return [k for k, v in sample.items()
                if not k.startswith("_") and isinstance(v, (int, float))][:15]

    # ── matrix building ───────────────────────────────────────────────────────

    def _build_matrix(self, units: list, features: list):
        valid, rows = [], []
        for u in units:
            try:
                row = [float(u.get(f, 0) or 0) for f in features]
                rows.append(row)
                valid.append(u)
            except Exception:
                continue
        if len(valid) < 4:
            raise ValueError(f"Need at least 4 valid records (got {len(valid)})")
        X = np.nan_to_num(np.array(rows, dtype=float))
        return StandardScaler().fit_transform(X), valid

    def _find_best_k(self, X, force_k=None):
        n = len(X)
        if force_k is not None:
            k = max(2, min(int(force_k), n // 2 or 2))
            labels = KMeans(n_clusters=k, n_init=10, random_state=42).fit_predict(X)
            try:
                sil = float(silhouette_score(X, labels))
                dbi = float(davies_bouldin_score(X, labels))
            except Exception:
                sil = dbi = 0.0
            return k, labels, sil, dbi
        max_k = min(6, n // 2)
        if max_k < 2:
            max_k = 2
        best_k, best_sil = 2, -1.0
        for k in range(2, max_k + 1):
            labels = KMeans(n_clusters=k, n_init=10, random_state=42).fit_predict(X)
            try:
                sil = float(silhouette_score(X, labels))
            except Exception:
                sil = -1.0
            if sil > best_sil:
                best_sil, best_k = sil, k
        final = KMeans(n_clusters=best_k, n_init=10, random_state=42)
        fl = final.fit_predict(X)
        try:
            sf = float(silhouette_score(X, fl))
            df = float(davies_bouldin_score(X, fl))
        except Exception:
            sf = df = 0.0
        return best_k, fl, round(sf, 3), round(df, 3)

    # ── cluster building ──────────────────────────────────────────────────────

    def _build_clusters(self, units, labels, k, sil, dbi, mode, features):
        clusters = []
        for cid in range(k):
            members = [u for u, m in zip(units, labels == cid) if m]
            if not members:
                continue
            centroid = self._compute_centroid(members, features)
            label = self._assign_label(members, centroid, mode, cid)
            clusters.append({
                "id":               cid,
                "label":            label,
                "unit_count":       len(members),
                "units":            members,
                "centroid":         centroid,
                "silhouette_score": sil,
                "davies_bouldin":   dbi,
            })
        return clusters

    def _compute_centroid(self, members: list, features: list) -> dict:
        centroid = {}
        for f in features:
            vals = [float(u.get(f, 0) or 0) for u in members]
            centroid[f"avg_{f}"] = round(float(np.mean(vals)), 3)

        # Core pricing stats — personas, budget estimation, analytics and
        # insights depend on these regardless of which features K-means used
        for col in ("price", "area", "price_per_sqm", "discount"):
            key = f"avg_{col}"
            if key not in centroid:
                vals = [float(u.get(col, 0) or 0) for u in members if (u.get(col) or 0)]
                centroid[key] = round(float(np.mean(vals)), 3) if vals else 0
        psms = sorted(float(u.get("price_per_sqm", 0) or 0)
                      for u in members if (u.get("price_per_sqm") or 0) > 0)
        centroid["median_price_per_sqm"] = round(psms[len(psms) // 2], 2) if psms else 0

        # Mode-specific extras
        sample = members[0]
        if "location" in sample:
            locs: dict[str, int] = {}
            for u in members:
                loc = str(u.get("location", "Unknown"))
                locs[loc] = locs.get(loc, 0) + 1
            centroid["locations"] = locs
        if "assigned_persona" in sample:
            personas: dict[str, int] = {}
            for u in members:
                p = str(u.get("assigned_persona", "Unknown"))
                personas[p] = personas.get(p, 0) + 1
            centroid["persona_breakdown"] = personas

        # Unsold-inventory lifecycle stats — REAL, from each member unit. Sold
        # units were dropped upstream, so these describe how stuck the LIVE stock is.
        doms = [int(u.get("days_on_market", 0) or 0) for u in members if u.get("days_on_market") is not None]
        if doms:
            centroid["avg_days_on_market"] = round(sum(doms) / len(doms), 1)
            centroid["stale_share"]        = round(sum(1 for d in doms if d >= 180) / len(doms), 3)
        readys = [int(u.get("is_ready_to_move", 0) or 0) for u in members]
        if readys:
            centroid["pct_ready_to_move"]  = round(sum(readys) / len(readys), 3)
        return centroid

    def _assign_label(self, members: list, centroid: dict, mode: str, cid: int) -> str:
        if mode == "crm":
            return _crm_label(
                centroid.get("avg_income_score", 2),
                centroid.get("avg_motivation_score", 2),
                centroid.get("avg_lead_quality_score", 50),
            )
        if mode == "units":
            return _unit_label(
                centroid.get("avg_price_per_sqm", 0),
                centroid.get("avg_is_north_coast", 0),
                centroid.get("avg_discount", 0),
            )
        # Generic: use most common value of _label_hint, or Segment N
        hints = [str(u.get("_label_hint", "")) for u in members if u.get("_label_hint")]
        if hints:
            from collections import Counter
            top = Counter(hints).most_common(1)[0][0]
            if top and top != "Unknown" and top != "nan":
                return top
        return f"Segment {cid + 1}"

    def _deduplicate_labels(self, clusters: list) -> list:
        seen: dict[str, int] = {}
        for c in clusters:
            lbl = c["label"]
            if lbl in seen:
                seen[lbl] += 1
                if seen[lbl] == 2:
                    for prev in clusters:
                        if prev["label"] == lbl and prev["id"] != c["id"]:
                            prev["label"] = f"{lbl} A"
                            break
                c["label"] = f"{lbl} {chr(64 + seen[lbl])}"
            else:
                seen[lbl] = 1
        return clusters
