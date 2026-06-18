# MARKESTATE — Simulation Tab: How It Works & Implementation

The Simulation tab ("Decision Sandbox") is a **NetLogo agent-based model** embedded
in the app and fed by your **actual pipeline run**. It lets a user drag sliders to
shift budget between channels, prioritize a segment, or switch AI-targeted vs blanket
targeting, and watch inventory clearance, cost per reservation, and wasted-lead rate
respond. Outcomes emerge from a lead-to-unit matching mechanic; nothing is hardcoded.

Source: `frontend/src/components/SimulationTab.jsx`, `frontend/src/components/NetLogoSandbox.jsx`,
`frontend/public/netlogo/` (the NetLogo Web engine + `market-sandbox.nlogo` model),
and `backend/sim_builder.py` (the data contract).

> Note: an earlier build used a custom HTML5-canvas Monte-Carlo funnel. That was
> replaced by this NetLogo model, which is driven by real run data rather than
> illustrative defaults.

---

## 1. What it demonstrates

A real estate developer is sitting on unsold stock. The sandbox asks: *given your
segments, your budget split, and your lead scores, how fast does inventory clear and
at what cost per reservation?* Because every quantity comes from your run, the model
is a live "what-if" over your own campaign, not a generic demo.

---

## 2. Data contract: `sim_payload`

The backend derives `sim_payload` from a completed result (`build_sim_payload`),
using only clustering/scoring/budget fields, so it is **identical on rule-based
(no-API-key) runs** — it needs your data, not the LLM. It is attached to every result
(and backfilled for older runs).

```jsonc
{
  "segments": [
    {
      "cluster_id": 0,
      "name": "Coastal Lifestyle Seekers",
      "unit_count": 47,            // real units in this segment
      "priority_weight": 0.31,     // lead-score share (sums to ~1 across segments)
      "est_leads": 420,
      "avg_cpl": 800,              // EGP cost per lead
      "channels": { "Instagram": 120000, "Email": 40000 }  // budget split (EGP)
    }
  ],
  "channels":     { "Instagram": 300000, "Email": 90000 }, // global per-channel totals
  "total_budget": 4200000,
  "assumptions": {
    "base_conversion_rate": 0.06,
    "weekly_spawn_share":   0.125,   // 1 / campaign_weeks
    "note": "Illustrative assumptions - editable in the sandbox; not a forecast."
  }
}
```

| Field | Source agent | Meaning in the model |
|---|---|---|
| `segments[].unit_count` | Clustering | Units held in each zone (inventory to clear) |
| `segments[].channels` / `channels` | Strategy budgets | Lead spawn rate per channel ∝ budget ÷ benchmark CPL |
| `segments[].priority_weight` | Lead Scoring | AI-targeted lead interest is drawn from these weights × channel affinity |
| `assumptions.base_conversion_rate` | Editable slider | Multiplied by how well the source channel matches the segment |

---

## 3. The model (NetLogo)

`market-sandbox.nlogo` runs in the **NetLogo Web** engine shipped under
`public/netlogo/` (a self-contained WASM/JS build, no server round-trips). The model
implements the lead-to-unit matching mechanic:

- **Zones** hold units proportional to each segment's real `unit_count`.
- **Leads** spawn per channel at a rate proportional to that channel's budget divided
  by its benchmark CPL.
- Each lead carries a **segment interest**. In **AI-targeted** mode, interest is drawn
  from the segments' `priority_weight` × channel affinity; in **Blanket** mode it is
  uniform (the contrast the demo highlights).
- A lead **converts** with `base_conversion_rate` multiplied by how well its source
  channel matches its target segment; conversion removes a unit from that zone.
- Emergent readouts: **inventory clearance**, **cost per reservation**, **wasted-lead
  rate**.

Because targeting quality changes which leads find matching units, AI-targeted runs
clear inventory faster and waste fewer leads than blanket spend, and the gap is
visible, not asserted.

---

## 4. Frontend integration

```
App.jsx  ── demoResult ──►  <SimulationTab result={demoResult} onApplyScenario={...} />
                                     │
                  result.sim_payload │  (or latest saved run, fetched on mount)
                                     ▼
                            <NetLogoSandbox simPayload onApplyScenario />
                                     │  postMessage bridge
                                     ▼
                   public/netlogo/ NetLogo Web engine + market-sandbox.nlogo
```

- `SimulationTab` takes the current run's `result`. If the browser has no run (e.g.
  after reload), it fetches the latest saved run from history so the sandbox shows a
  real campaign rather than sample data.
- `NetLogoSandbox` loads the NetLogo Web engine in an iframe/adapter, pushes
  `sim_payload` in as the model's initial state, and reads slider/outcome values back
  out via a `postMessage` bridge.
- **Stretch — scenario → plan:** when the user finds a better channel mix in the
  sandbox, `onApplyScenario` scales each strategy's channel budgets so the global
  per-channel totals match the scenario and persists it as a user override
  (`PATCH /pipeline/result/{job_id}`). The sandbox can thus feed edits back into the
  real campaign.

---

## 5. The methodology mapping (shown under the model)

| Sandbox concept | Pipeline source | Note |
|---|---|---|
| Unit inventory per zone | Clustering Agent | Units ∝ real `unit_count` per segment |
| Lead spawn rate per channel | Strategy budgets | Leads ∝ channel budget ÷ benchmark CPL |
| Lead segment interest | Lead Scoring | AI mode draws from priority weights × channel affinity |
| Conversion probability | Editable assumption | Base rate slider × channel-segment match |

---

## 6. Why NetLogo

Using a recognized agent-based-modeling platform (rather than a bespoke canvas loop)
makes the simulation defensible as methodology: it is a standard ABM tool, the model
code is inspectable, and the dynamics are reproducible. The trade-off is bundle weight
(the engine is ~4.5 MB under `public/netlogo/`); `vite.config.js` restricts dev-time
dependency scanning to `index.html` so Vite does not try to parse the engine's
minified scripts.

---

*Generated from source analysis of `sim_builder.py`, `SimulationTab.jsx`,
`NetLogoSandbox.jsx`, and `public/netlogo/`.*
