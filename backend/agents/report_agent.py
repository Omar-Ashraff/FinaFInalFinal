"""
ReportAgent
-----------
Final layer — consumes ALL pipeline outputs and generates a
professional branded PDF report downloadable by the user.

Sections:
  1. Cover page
  2. Executive Summary
  3. Unit Clustering Analysis
  4. Buyer Personas
  5. Market Research & Strategy
  6. Campaign Plan
  7. Content & Targeting
  8. Analytics & ROI
"""

import io
import logging
from datetime import datetime
from typing import Any

from reportlab.lib                       import colors
from reportlab.lib.enums                 import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes             import A4
from reportlab.lib.styles                import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units                 import mm
from reportlab.platypus                  import (
    BaseDocTemplate, Frame, PageTemplate,
    Paragraph, Spacer, Table, TableStyle,
    HRFlowable, PageBreak, KeepTogether,
)

logger = logging.getLogger(__name__)

# ── Brand colors ──────────────────────────────────────────────────────────────
TEAL    = colors.HexColor("#0E8B8B")
TEAL_LT = colors.HexColor("#E0F4F4")
BLACK   = colors.HexColor("#0C0C0C")
OFF_WH  = colors.HexColor("#F7F4F0")
DARK    = colors.HexColor("#1A1410")
MED     = colors.HexColor("#5A4A3A")
MUTED   = colors.HexColor("#8A7A6A")
WHITE   = colors.white

W, H    = A4  # 210 × 297 mm


class ReportAgent:
    """Final layer — PDF report generation."""

    def run(self, pipeline_result: dict[str, Any]) -> bytes:
        buf = io.BytesIO()
        try:
            self._build(buf, pipeline_result)
            return buf.getvalue()
        except Exception as e:
            logger.error(f"[ReportAgent] PDF generation error: {e}")
            raise

    # ── document setup ────────────────────────────────────────────────────────

    def _build(self, buf, result):
        doc = BaseDocTemplate(
            buf,
            pagesize=A4,
            leftMargin=18*mm, rightMargin=18*mm,
            topMargin=22*mm, bottomMargin=22*mm,
            title="MARKESTATE Campaign Report",
            author="MARKESTATE Multi-Agent AI",
        )

        content_frame = Frame(
            doc.leftMargin, doc.bottomMargin,
            W - doc.leftMargin - doc.rightMargin,
            H - doc.topMargin - doc.bottomMargin,
            id="main",
        )
        cover_frame = Frame(0, 0, W, H, id="cover")

        doc.addPageTemplates([
            PageTemplate(id="cover",   frames=[cover_frame], onPage=self._cover_page),
            PageTemplate(id="content", frames=[content_frame], onPage=self._content_page),
        ])

        styles = self._styles()
        story  = self._build_story(result, styles)
        doc.build(story)

    # ── page decorators ───────────────────────────────────────────────────────

    def _cover_page(self, canvas, doc):
        canvas.saveState()
        # Full black background
        canvas.setFillColor(BLACK)
        canvas.rect(0, 0, W, H, fill=1, stroke=0)
        # Teal accent bar left edge
        canvas.setFillColor(TEAL)
        canvas.rect(0, 0, 6*mm, H, fill=1, stroke=0)
        # Grid lines
        canvas.setStrokeColor(colors.HexColor("#1C1C1C"))
        canvas.setLineWidth(0.5)
        for x in range(0, int(W), 28):
            canvas.line(x, 0, x, H)
        for y in range(0, int(H), 28):
            canvas.line(0, y, W, y)
        canvas.restoreState()

    def _content_page(self, canvas, doc):
        canvas.saveState()
        # Header bar
        canvas.setFillColor(BLACK)
        canvas.rect(0, H - 14*mm, W, 14*mm, fill=1, stroke=0)
        canvas.setFillColor(TEAL)
        canvas.rect(0, H - 14*mm, 5*mm, 14*mm, fill=1, stroke=0)
        canvas.setFont("Helvetica-Bold", 7)
        canvas.setFillColor(WHITE)
        canvas.drawString(10*mm, H - 8*mm, "MARKESTATE")
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(colors.HexColor("#8A7A6A"))
        canvas.drawRightString(W - 10*mm, H - 8*mm, "Multi-Agent Marketing Campaign Report")
        # Footer
        canvas.setFillColor(OFF_WH)
        canvas.rect(0, 0, W, 10*mm, fill=1, stroke=0)
        canvas.setStrokeColor(colors.HexColor("#E0DDD8"))
        canvas.setLineWidth(0.5)
        canvas.line(0, 10*mm, W, 10*mm)
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(MUTED)
        canvas.drawString(18*mm, 3.5*mm, f"Generated {datetime.now().strftime('%d %B %Y')}")
        canvas.drawCentredString(W / 2, 3.5*mm, "MARKESTATE · NGU 2025")
        canvas.drawRightString(W - 18*mm, 3.5*mm, f"Page {doc.page}")
        canvas.restoreState()

    # ── styles ────────────────────────────────────────────────────────────────

    def _styles(self):
        base = getSampleStyleSheet()
        def s(name, **kw):
            return ParagraphStyle(name, parent=base["Normal"], **kw)

        return {
            "cover_title":   s("ct",  fontName="Helvetica-Bold", fontSize=48, textColor=WHITE,       leading=52, spaceAfter=4),
            "cover_accent":  s("ca",  fontName="Helvetica-Bold", fontSize=48, textColor=TEAL,        leading=52, spaceAfter=20),
            "cover_sub":     s("cs",  fontName="Helvetica",      fontSize=14, textColor=colors.HexColor("#A89880"), leading=20, spaceAfter=8, fontStyle="italic"),
            "cover_tag":     s("ctg", fontName="Helvetica-Bold", fontSize=9,  textColor=TEAL,        spaceAfter=32, leading=14),
            "cover_meta":    s("cm",  fontName="Helvetica",      fontSize=9,  textColor=MUTED,       leading=14),
            "h1":            s("h1",  fontName="Helvetica-Bold", fontSize=20, textColor=DARK,        spaceBefore=10, spaceAfter=6,  leading=24),
            "h2":            s("h2",  fontName="Helvetica-Bold", fontSize=13, textColor=DARK,        spaceBefore=8,  spaceAfter=4,  leading=17),
            "h3":            s("h3",  fontName="Helvetica-Bold", fontSize=10, textColor=MED,         spaceBefore=6,  spaceAfter=3,  leading=14),
            "label":         s("lb",  fontName="Helvetica-Bold", fontSize=8,  textColor=MUTED,       spaceAfter=2,  leading=11,    wordWrap="CJK"),
            "body":          s("bd",  fontName="Helvetica",      fontSize=9,  textColor=MED,         spaceAfter=4,  leading=14),
            "body_dark":     s("bdd", fontName="Helvetica",      fontSize=9,  textColor=DARK,        spaceAfter=4,  leading=14),
            "tag":           s("tg",  fontName="Helvetica-Bold", fontSize=8,  textColor=TEAL,        spaceAfter=2,  leading=12),
            "italic":        s("it",  fontName="Helvetica-Oblique", fontSize=9, textColor=MED,       spaceAfter=4,  leading=14),
            "caption":       s("cp",  fontName="Helvetica",      fontSize=8,  textColor=MUTED,       spaceAfter=2,  leading=12),
        }

    # ── story builder ─────────────────────────────────────────────────────────

    def _build_story(self, result, st):
        clusters     = result.get("clusters",      [])
        personas     = result.get("personas",      [])
        strategies   = result.get("strategies",    [])
        campaign     = result.get("campaign_plan", {})
        content      = result.get("content",       {})
        analytics    = result.get("analytics",     {})
        summary      = campaign.get("executive_summary", {})
        phases       = campaign.get("phases",       [])
        weekly       = campaign.get("weekly_plan",  [])
        content_lib  = content.get("content_library", [])
        km           = analytics.get("key_metrics", {})

        story = []

        # ── Cover ──────────────────────────────────────────────────────────
        story.append(NextPageTemplate("cover"))
        story.append(Spacer(1, 68*mm))
        story.append(Paragraph("MARK", st["cover_title"]))
        story.append(Paragraph("ESTATE", st["cover_accent"]))
        story.append(Spacer(1, 6*mm))
        story.append(Paragraph("Multi-Agent Marketing Campaign Report", st["cover_sub"]))
        story.append(Spacer(1, 10*mm))
        story.append(Paragraph("NGU GRADUATION PROJECT · 2025", st["cover_tag"]))
        story.append(Spacer(1, 24*mm))

        meta_rows = [
            ("Clusters Identified",  str(len(clusters))),
            ("Personas Generated",   str(len(personas))),
            ("Campaign Duration",    f"{campaign.get('total_weeks', 'N/A')} weeks"),
            ("Est. Total Leads",     f"{campaign.get('total_est_leads', 0):,}"),
            ("Total Budget",         f"{campaign.get('total_budget', 0):,} EGP"),
            ("Projected ROI",        km.get("projected_roi", "N/A")),
            ("Generated",            datetime.now().strftime("%d %B %Y, %H:%M")),
        ]
        for label, val in meta_rows:
            story.append(Paragraph(f"<b>{label}:</b>  {val}", st["cover_meta"]))
        story.append(PageBreak())

        # ── Content pages ──────────────────────────────────────────────────
        story.append(NextPageTemplate("content"))

        # 1. Executive Summary
        story += self._section_header("01", "EXECUTIVE SUMMARY", st)
        if summary.get("headline"):
            story.append(Paragraph(summary["headline"], st["h2"]))
        if summary.get("overview"):
            story.append(Paragraph(summary["overview"], st["body"]))
        if summary.get("key_insight"):
            story.append(self._insight_box(summary["key_insight"], st))
        if summary.get("recommended_budget_split"):
            story.append(Paragraph("<b>Budget Split:</b> " + summary["recommended_budget_split"], st["body"]))
        if summary.get("risk_mitigation"):
            story.append(Paragraph("<b>Risk Mitigation:</b> " + summary["risk_mitigation"], st["body"]))
        if summary.get("success_metrics"):
            for m in summary["success_metrics"]:
                story.append(Paragraph(f"  •  {m}", st["body"]))
        story.append(Spacer(1, 6*mm))

        # KPI table
        if km:
            kpi_data = [
                ["METRIC", "VALUE"],
                ["Projected ROI",          km.get("projected_roi", "N/A")],
                ["Projected Reservations", str(km.get("projected_reservations", "N/A"))],
                ["Cost Per Lead",          f"{km.get('cost_per_lead', 0):,} EGP" if km.get('cost_per_lead') else "N/A"],
                ["Cost Per Reservation",   f"{km.get('cost_per_reservation', 0):,} EGP" if km.get('cost_per_reservation') else "N/A"],
                ["Payback Period",         km.get("payback_weeks", "N/A")],
            ]
            story.append(self._table(kpi_data, col_widths=[100*mm, 60*mm]))
        story.append(PageBreak())

        # 2. Clustering
        story += self._section_header("02", "UNIT CLUSTERING ANALYSIS", st)
        story.append(Paragraph(
            f"K-Means clustering identified {len(clusters)} distinct buyer segments from the dataset. "
            "Each cluster represents a unique combination of price tier, location, area, view type, and delivery timeline.",
            st["body"]
        ))
        story.append(Spacer(1, 4*mm))
        if clusters:
            c_data = [["CLUSTER", "UNITS", "AVG PRICE", "AVG PRICE/SQM", "LOCATION"]]
            for c in clusters:
                cent = c.get("centroid", {})
                locs = c.get("locations", {})
                top_loc = max(locs, key=locs.get) if locs else "Cairo"
                c_data.append([
                    c.get("label", f"Cluster {c.get('id')}"),
                    str(c.get("unit_count", 0)),
                    f"{cent.get('avg_price', 0)/1_000_000:.1f}M EGP" if cent.get("avg_price") else "N/A",
                    f"{cent.get('avg_price_psm', 0):,.0f} EGP" if cent.get("avg_price_psm") else "N/A",
                    top_loc,
                ])
            story.append(self._table(c_data, col_widths=[50*mm, 20*mm, 35*mm, 40*mm, 30*mm]))
        story.append(PageBreak())

        # 3. Buyer Personas
        story += self._section_header("03", "BUYER PERSONAS", st)
        story.append(Paragraph(
            "Claude LLM generated a detailed buyer persona for each cluster, matching unit attributes to real buyer psychology.",
            st["body"]
        ))
        for p in personas:
            story.append(Spacer(1, 5*mm))
            block = [
                Paragraph(p.get("name", ""), st["h2"]),
                Paragraph(f"{p.get('age_range','N/A')}  ·  {p.get('income_level','N/A')}  ·  Budget: {p.get('budget_range','N/A')}", st["body"]),
                Paragraph(p.get("description", ""), st["italic"]),
            ]
            if p.get("motivations"):
                block.append(Paragraph("<b>Motivations:</b>  " + "  ·  ".join(p["motivations"][:3]), st["body"]))
            if p.get("preferred_channels"):
                block.append(Paragraph("<b>Channels:</b>  " + "  ·  ".join(p["preferred_channels"][:4]), st["body"]))
            if p.get("messaging_angle"):
                block.append(Paragraph(f"<i>\"{p['messaging_angle']}\"</i>", st["italic"]))
            story.append(KeepTogether(block))
        story.append(PageBreak())

        # 4. Market Research & Strategy
        story += self._section_header("04", "MARKET RESEARCH & STRATEGY", st)
        for s in strategies:
            mr  = s.get("market_research", {})
            msg = s.get("messaging", {})
            story.append(KeepTogether([
                Paragraph(s.get("persona_name", ""), st["h2"]),
                Paragraph(
                    f"Location: {mr.get('location','N/A')}  ·  "
                    f"Demand: {mr.get('demand_trend','N/A')}  ·  "
                    f"Avg PSM: {mr.get('avg_price_psm',0):,} EGP  ·  "
                    f"Budget: {s.get('total_budget',0):,} EGP  ·  "
                    f"Est. Leads: {s.get('est_leads',0)}",
                    st["body"]
                ),
                Paragraph(f"<b>Competitive advantage:</b> {mr.get('competitive_advantage','')}", st["body"]),
            ]))
            if msg:
                m_data = [
                    ["EMOTIONAL", "RATIONAL", "LIFESTYLE"],
                    [msg.get("emotional",""), msg.get("rational",""), msg.get("lifestyle","")],
                ]
                story.append(self._table(m_data, col_widths=[58*mm, 58*mm, 58*mm], italic_rows=[1]))
            # Budget allocation
            alloc = s.get("budget_allocation", {})
            if alloc:
                a_data = [["CHANNEL", "BUDGET (EGP)"]] + [[k, f"{v:,}"] for k, v in alloc.items()]
                story.append(self._table(a_data, col_widths=[100*mm, 60*mm]))
            story.append(Spacer(1, 4*mm))
            story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#E0DDD8")))
        story.append(PageBreak())

        # 5. Campaign Plan
        story += self._section_header("05", "CAMPAIGN PLAN", st)
        story.append(Paragraph(
            f"{campaign.get('total_weeks','N/A')}-week campaign across {len(phases)} phases targeting "
            f"{campaign.get('personas_targeted',0)} personas with {campaign.get('total_units_planned',0):,} prioritised units.",
            st["body"]
        ))
        if phases:
            story.append(Spacer(1, 4*mm))
            ph_data = [["PHASE", "WEEKS", "GOAL", "CHANNELS"]]
            for ph in phases:
                ph_data.append([
                    ph.get("phase", ""),
                    ", ".join(str(w) for w in ph.get("weeks", [])),
                    ph.get("goal", "")[:80] + ("..." if len(ph.get("goal","")) > 80 else ""),
                    ", ".join(ph.get("channels", [])[:3]),
                ])
            story.append(self._table(ph_data, col_widths=[28*mm, 20*mm, 80*mm, 46*mm]))
        story.append(Spacer(1, 5*mm))
        story.append(Paragraph("Week-by-Week Summary", st["h2"]))
        if weekly:
            w_data = [["WEEK", "PHASE", "THEME"]]
            for wk in weekly:
                w_data.append([
                    f"Week {wk.get('week','')}",
                    wk.get("phase", ""),
                    wk.get("theme", "")[:70] + ("..." if len(wk.get("theme","")) > 70 else ""),
                ])
            story.append(self._table(w_data, col_widths=[20*mm, 30*mm, 124*mm]))
        story.append(PageBreak())

        # 6. Content & Targeting
        story += self._section_header("06", "CONTENT & TARGETING", st)
        story.append(Paragraph(
            f"The Content Agent produced {content.get('total_assets', 0)} creative assets across "
            f"{content.get('total_personas', 0)} personas, including phase-aware copy, "
            "video scripts, WhatsApp sequences, Instagram captions, and platform targeting lists.",
            st["body"]
        ))
        for cl in content_lib:
            persona_name = cl.get("persona", "")
            story.append(Spacer(1, 5*mm))
            story.append(Paragraph(persona_name, st["h2"]))

            # Targeting summary
            tgt = cl.get("targeting", {})
            fb  = tgt.get("facebook", {})
            gl  = tgt.get("google", {})
            li  = tgt.get("linkedin", {})
            if fb.get("interests"):
                story.append(Paragraph("<b>Facebook Interests:</b> " + ", ".join(fb["interests"][:6]), st["body"]))
            if fb.get("age_range"):
                story.append(Paragraph(f"<b>Age Range:</b> {fb['age_range']}  ·  <b>Locations:</b> {', '.join((fb.get('location') or fb.get('locations') or [])[:3])}", st["body"]))
            if gl.get("keywords"):
                story.append(Paragraph("<b>Google Keywords:</b> " + ", ".join(gl["keywords"][:4]), st["body"]))
            if li.get("job_titles"):
                story.append(Paragraph(
                    f"<b>LinkedIn:</b> {', '.join(li['job_titles'][:3])}  ·  {', '.join(li.get('industries',[])[:3])}",
                    st["body"]
                ))

            # Phase copy sample
            phase_copy = cl.get("phase_copy", [])
            if phase_copy:
                story.append(Paragraph("Sample Phase Copy", st["h3"]))
                pc_data = [["PHASE", "HEADLINE", "CTA"]]
                for pc in phase_copy[:4]:
                    pc_data.append([pc.get("phase",""), pc.get("headline","")[:50], pc.get("cta","")])
                story.append(self._table(pc_data, col_widths=[28*mm, 100*mm, 46*mm]))

            # WhatsApp sequence
            wapp = cl.get("whatsapp_sequence", [])
            if wapp:
                story.append(Paragraph("WhatsApp Drip Sequence", st["h3"]))
                for msg in wapp:
                    story.append(Paragraph(
                        f"<b>Msg {msg.get('message_number')} ({msg.get('timing','')}):</b> {msg.get('text','')}",
                        st["body"]
                    ))

            story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#E0DDD8")))
        story.append(PageBreak())

        # 7. Analytics & ROI
        story += self._section_header("07", "ANALYTICS & ROI", st)
        base = analytics.get("baseline_scenario", {})
        opt  = analytics.get("optimized_scenario", {})
        if base and opt:
            story.append(Paragraph("Baseline vs AI-Optimized Scenario", st["h2"]))
            cmp_data = [
                ["METRIC",               "BASELINE",                   "AI-OPTIMIZED"],
                ["Total Leads",          str(base.get("leads",0)),      str(opt.get("leads",0))],
                ["Site Visits",          str(base.get("site_visits",0)),str(opt.get("site_visits",0))],
                ["Reservations",         str(base.get("reservations",0)),str(opt.get("reservations",0))],
                ["Sales",                str(base.get("sales",0)),      str(opt.get("sales",0))],
                ["Cost Per Lead",        f"{base.get('cpl',0):,} EGP",  f"{opt.get('cpl',0):,} EGP"],
                ["Conversion Rate",      base.get("conversion_rate","N/A"), opt.get("conversion_rate","N/A")],
                ["Projected Revenue",    f"{base.get('projected_revenue',0)//1000}K EGP", f"{opt.get('projected_revenue',0)//1000}K EGP"],
                ["ROI",                  f"{base.get('roi_pct',0):.0f}%", f"{opt.get('roi_pct',0):.0f}%"],
            ]
            story.append(self._table(cmp_data, col_widths=[60*mm, 57*mm, 57*mm], highlight_last_col=True))

        forecast = analytics.get("revenue_forecast", {})
        if forecast.get("base"):
            story.append(Spacer(1, 6*mm))
            story.append(Paragraph("Revenue Forecast", st["h2"]))
            story.append(Paragraph(forecast.get("basis", ""), st["caption"]))
            fc_data = [
                ["CONSERVATIVE",                   "BASE CASE",                      "OPTIMISTIC"],
                [f"{forecast.get('conservative',0)//1000}K EGP", f"{forecast.get('base',0)//1000}K EGP", f"{forecast.get('optimistic',0)//1000}K EGP"],
            ]
            story.append(self._table(fc_data, col_widths=[58*mm, 58*mm, 58*mm]))

        per_p = analytics.get("per_persona_metrics", [])
        if per_p:
            story.append(Spacer(1, 6*mm))
            story.append(Paragraph("Per-Persona Projections", st["h2"]))
            pp_data = [["PERSONA", "BUDGET", "LEADS", "VISITS", "RESERVATIONS", "CPL"]]
            for p in per_p:
                pp_data.append([
                    p.get("persona",""),
                    f"{p.get('budget',0):,} EGP",
                    str(p.get("est_leads",0)),
                    str(p.get("est_visits",0)),
                    str(p.get("est_reservations",0)),
                    f"{p.get('cpl',0):,} EGP",
                ])
            story.append(self._table(pp_data, col_widths=[42*mm, 28*mm, 18*mm, 18*mm, 30*mm, 38*mm]))

        # ── 8. DATA INSIGHTS ─────────────────────────────────────────────────
        ins_block = result.get("insights") or {}
        ins_items = ins_block.get("insights") or []
        if ins_items:
            story.append(Spacer(1, 8*mm))
            story += self._section_header("08", "DATA INSIGHTS & RECOMMENDED ACTIONS", st)
            if ins_block.get("narrative"):
                story.append(self._insight_box(ins_block["narrative"], st))
                story.append(Spacer(1, 4*mm))
            ins_data = [["", "FINDING", "RECOMMENDED ACTION"]]
            for i in ins_items[:10]:
                ins_data.append([
                    i.get("severity", "").upper(),
                    Paragraph(f"<b>{i.get('title','')}</b><br/>{i.get('finding','')}", st["body"]),
                    Paragraph(i.get("action", ""), st["body"]),
                ])
            story.append(self._table(ins_data, col_widths=[26*mm, 74*mm, 74*mm]))

        return story

    # ── helpers ───────────────────────────────────────────────────────────────

    def _section_header(self, num, title, st):
        return [
            HRFlowable(width="100%", thickness=1.5, color=TEAL, spaceAfter=4),
            Paragraph(f'<font color="#0E8B8B">{num}</font>  {title}', st["h1"]),
            Spacer(1, 3*mm),
        ]

    def _insight_box(self, text, st):
        data = [[Paragraph(f'<b><font color="#0E8B8B">KEY INSIGHT</font></b><br/>{text}', st["body"])]]
        t = Table(data, colWidths=[W - 36*mm])
        t.setStyle(TableStyle([
            ("BACKGROUND",   (0,0), (-1,-1), TEAL_LT),
            ("LEFTPADDING",  (0,0), (-1,-1), 10),
            ("RIGHTPADDING", (0,0), (-1,-1), 10),
            ("TOPPADDING",   (0,0), (-1,-1), 8),
            ("BOTTOMPADDING",(0,0), (-1,-1), 8),
            ("LINEBEFORE",   (0,0), (0,-1),  3, TEAL),
        ]))
        return t

    def _table(self, data, col_widths=None, italic_rows=None, highlight_last_col=False):
        if col_widths is None:
            avail = W - 36*mm
            col_widths = [avail / len(data[0])] * len(data[0])

        style = [
            # Header
            ("BACKGROUND",   (0,0), (-1,0),  BLACK),
            ("TEXTCOLOR",    (0,0), (-1,0),  WHITE),
            ("FONTNAME",     (0,0), (-1,0),  "Helvetica-Bold"),
            ("FONTSIZE",     (0,0), (-1,0),  7.5),
            ("TOPPADDING",   (0,0), (-1,0),  5),
            ("BOTTOMPADDING",(0,0), (-1,0),  5),
            ("LEFTPADDING",  (0,0), (-1,-1), 6),
            ("RIGHTPADDING", (0,0), (-1,-1), 6),
            # Body
            ("FONTNAME",     (0,1), (-1,-1), "Helvetica"),
            ("FONTSIZE",     (0,1), (-1,-1), 8),
            ("TEXTCOLOR",    (0,1), (-1,-1), DARK),
            ("TOPPADDING",   (0,1), (-1,-1), 4),
            ("BOTTOMPADDING",(0,1), (-1,-1), 4),
            ("ROWBACKGROUNDS",(0,1),(-1,-1), [WHITE, OFF_WH]),
            ("GRID",         (0,0), (-1,-1), 0.4, colors.HexColor("#E0DDD8")),
            ("VALIGN",       (0,0), (-1,-1), "TOP"),
        ]
        if highlight_last_col:
            style += [
                ("TEXTCOLOR",  (-1,1), (-1,-1), TEAL),
                ("FONTNAME",   (-1,1), (-1,-1), "Helvetica-Bold"),
            ]
        if italic_rows:
            for r in italic_rows:
                style.append(("FONTNAME", (0,r), (-1,r), "Helvetica-Oblique"))
                style.append(("TEXTCOLOR", (0,r), (-1,r), MED))

        # Wrap strings in Paragraphs for text wrapping
        wrapped = []
        body_style = ParagraphStyle("ts", fontName="Helvetica", fontSize=8, textColor=DARK, leading=11, wordWrap="CJK")
        hdr_style  = ParagraphStyle("ths", fontName="Helvetica-Bold", fontSize=7.5, textColor=WHITE, leading=10)
        for ri, row in enumerate(data):
            new_row = []
            for ci, cell in enumerate(row):
                s = hdr_style if ri == 0 else body_style
                if italic_rows and ri in italic_rows:
                    s = ParagraphStyle("ti", fontName="Helvetica-Oblique", fontSize=8, textColor=MED, leading=11)
                new_row.append(Paragraph(str(cell), s) if isinstance(cell, str) else cell)
            wrapped.append(new_row)

        t = Table(wrapped, colWidths=col_widths, repeatRows=1)
        t.setStyle(TableStyle(style))
        return t


# Needed for switching page templates mid-story
from reportlab.platypus import ActionFlowable

class NextPageTemplate(ActionFlowable):
    def __init__(self, pt):
        ActionFlowable.__init__(self, ('nextPageTemplate', pt))
