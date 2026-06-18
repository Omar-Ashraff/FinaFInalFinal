# MARKESTATE — Simulation Tab: How It Works & Implementation

The Simulation tab is an **agent-based funnel model** rendered live on an HTML5
canvas. It visualizes hundreds of individual buyer "agents" flowing through the
marketing funnel and converting (or dropping out) at probabilistic gates, so a viewer
can *watch* the difference between traditional marketing and MARKESTATE's
AI-optimized approach instead of just reading a number.

Source: `frontend/src/components/SimulationTab.jsx` + `Simulation.module.css`.

---

## 1. What it demonstrates

The whole point is a side-by-side behavioral comparison:

- **Baseline (Traditional)** mode uses low stage-conversion probabilities.
- **AI-Optimized (MARKESTATE)** mode uses higher probabilities and a faster funnel,
  representing the uplift from persona-matched targeting, channel timing, and lead
  prioritization.

Same number of buyers enter; far more reach "Converted" under AI mode. It is the
Analytics agent's funnel math, made visible and interactive.

---

## 2. The domain model

### 2.1 Personas

Four buyer types, each with a color and a primary channel (purely for visualization):

| Persona | Color | Channel |
|---|---|---|
| Luxury Buyers | teal `#0E8B8B` | Instagram |
| Young Professionals | blue `#3B82F6` | Facebook |
| Family Segments | amber `#F59E0B` | WhatsApp |
| Investors | violet `#8B5CF6` | LinkedIn |

Agents are assigned a persona round-robin (`i % PERSONAS.length`).

### 2.2 Funnel stages

Four stages mapped to fixed horizontal positions on the canvas:

```
 Awareness        Consideration        Decision         Converted
   x=0.12            x=0.37             x=0.63            x=0.88
   ████              ░░░░               ░░░░              ████
   (teal)           (blue)             (amber)           (green)
```

Stage index 0→1→2 are the three transitions; reaching index 3 means **Converted**.

### 2.3 Conversion rate vectors

Each mode is a 3-element array, one probability per stage transition:

| Transition | AI default | Baseline default |
|---|---|---|
| Awareness → Consideration | 0.92 | 0.70 |
| Consideration → Decision | 0.78 | 0.45 |
| Decision → Converted | 0.72 | 0.35 |

```js
const DEFAULT_AI_RATES       = [0.92, 0.78, 0.72]
const DEFAULT_BASELINE_RATES = [0.70, 0.45, 0.35]
```

These defaults can be **replaced with real numbers** loaded from a completed pipeline
run (see §6).

---

## 3. The agent

Each buyer is a plain object created by `makeAgent(id, personaIdx, useAI)`:

```js
{
  id, personaIdx,
  x, y,                       // canvas pixel position
  stage: 0,                   // current funnel stage (0..3)
  progress: Math.random(),    // 0..1 progress toward the next gate
  speed: 0.3 + rand*0.4,      // individual pace
  converted: false,
  dropped: false,
  noise: rand * 2π,           // phase offset for vertical wobble
  useAI,
}
```

Agents start near the Awareness column with a small horizontal spread and a random
vertical position, so the cloud looks organic rather than gridded.

### 3.1 Agent lifecycle (the state machine)

`advanceAgent(agent, dt, convRates, speedMult)` runs every frame for every live
agent:

```
if converted or dropped:  frozen, return as-is

progress += dt × speed × speedMult × 0.6

when progress reaches 1.0 (agent arrives at the next gate):
    roll = random()
    if roll < convRates[stage]:        # passed the gate
        stage += 1
        if stage >= 3:  → CONVERTED (frozen at Converted column)
        else:           → advance, reset progress to 0
    else:                              # failed the gate
        → DROPPED (removed from funnel)
```

So conversion is a **chain of probabilistic gates**: an agent must survive all three
rolls to convert. Because AI rates are higher at every gate, the compound survival
probability is dramatically larger:

```
AI:        0.92 × 0.78 × 0.72 ≈ 0.52   (~52% convert)
Baseline:  0.70 × 0.45 × 0.35 ≈ 0.11   (~11% convert)
```

That compounding is exactly why the two modes look so different on screen.

### 3.2 Positioning

- **Horizontal** (`agentX`): linear interpolation between the current stage column and
  the next, by `progress`. Converted agents snap to the final column.
- **Vertical** (`agentY`): base position plus `sin(t × speed + noise) × 6`, a gentle
  per-agent wobble so the dots feel alive rather than static.

---

## 4. Rendering pipeline (canvas)

### 4.1 High-DPI setup
`setupCanvas` sizes the canvas for the device pixel ratio (`W=800 × H=420` logical,
scaled by `devicePixelRatio`) so it stays crisp on retina displays, then draws once.

### 4.2 The draw function
`draw()` repaints the whole frame each tick:

1. Clear, scale by DPR.
2. Paint the background, then the four stage zones (tinted columns) with uppercase
   stage labels and dashed dividers between them.
3. For every non-dropped agent: draw a filled circle at `(agentX, agentY)`, colored by
   persona. Converted agents are slightly larger (r=6 vs 4) with a green stroke ring,
   so successes visibly "pop."

Rendering reads from `stateRef.current` (a ref, not state) so the animation loop never
triggers React re-renders on the hot path.

---

## 5. The animation loop and React state

### 5.1 Refs vs state (performance design)
The live simulation data (`agents`, `t`) lives in **`stateRef`**, a mutable ref, not
in React state. Only the **aggregate stats** (converted / in-funnel / dropped counts,
per-persona tallies) are pushed into React state for the KPI panel. This keeps the
60fps canvas loop off React's render path.

### 5.2 The tick
`tick(dt)` advances the model one step:

```
for each agent:  advanceAgent(...)            # using current mode's rates
recompute t, write back to stateRef
recompute aggregate stats → setStats(...)     # KPI panel updates
draw()                                         # repaint canvas
```

Rates and a `speedMult` (AI funnel runs 1.4× faster) are selected by the current mode.

### 5.3 The requestAnimationFrame loop
A `useEffect` keyed on `running` drives the loop:

```
while running:
    rafRef = requestAnimationFrame(loop)
    dt = min((ts - last)/1000, 0.05) × speed   # frame delta, clamped, ×speed slider
    tick(dt)
cleanup: cancelAnimationFrame(rafRef)
```

The `dt` clamp at 0.05 s prevents huge jumps after a tab is backgrounded; the `speed`
slider (0.5×–4×) multiplies it.

---

## 6. Loading real pipeline data

The simulation can run on **actual conversion rates derived from a completed run**,
not just the defaults. This is what ties the toy to the real product.

`applyRunRates()`:
1. Fetches the selected run's result (`getPipelineResult`).
2. Reads `analytics.baseline_scenario` and `analytics.optimized_scenario`.
3. Derives a 3-stage rate vector from each via `computeRates`:
   ```
   [ site_visits / leads,
     reservations / site_visits,
     sales / reservations ]            # each clamped to [0.01, 0.99]
   ```
4. Sets `aiRates` / `baselineRates` to those derived vectors.
5. Stores `runMeta` (run name, projected ROI, baseline vs optimized leads) for a small
   caption, and re-seeds the agents.

`clearRunRates()` reverts to the built-in defaults. If no runs exist yet, the panel
shows a hint to complete a pipeline run first.

---

## 7. Controls and configuration

| Control | Effect |
|---|---|
| Mode toggle | AI-Optimized vs Baseline (swaps the rate vector + speed multiplier) |
| Agent Count slider | 20–120 buyers; re-seeds the simulation |
| Speed slider | 0.5×–4× time multiplier on the frame delta |
| Run Simulation / Pause | Starts/stops the rAF loop |
| Reset | Re-seeds agents at Awareness and redraws |
| Data Source select | Load conversion rates from a real completed run |

### KPI panel (live React state)
Converted · In Funnel · Dropped · Conversion Rate, plus a per-persona breakdown with
progress bars (converted / total per persona).

### Methodology mapping
Below the canvas, a static "How the Model Works" section maps each simulation concept
to the agent that produces it (Cluster Assignment → Clustering Agent, Persona Behavior
→ Persona Agent, Conversion Rate → Analytics Agent, etc.), so the visual is explicitly
tied back to the pipeline.

---

## 8. Implementation note: the reset fix

`reset()` originally read `agentCount` and `useAI` from the closure it was created in,
but every caller did `setState(...)` immediately before calling it, so the closure
still held the **previous** values. Dragging Agent Count to 80 would re-seed with 70;
switching to Baseline would re-seed still in AI mode.

The fix makes `reset(nextCount, nextAI)` accept explicit values, defaulting to current
state only when called with no arguments:

```js
const reset = (nextCount = agentCount, nextAI = useAI) => {
  setRunning(false)
  cancelAnimationFrame(rafRef.current)
  initAgents(nextCount, nextAI)
  requestAnimationFrame(() => drawRef.current?.())
}
```

Callers now pass the new value directly (e.g. `reset(v)` from the slider,
`reset(agentCount, true)` from the AI toggle). This also removed two nested
`setTimeout(50)` calls that caused a visible stutter; re-seeding is now synchronous
with a single rAF redraw.

---

## 9. Summary

The Simulation tab is a Monte-Carlo-style agent model: N independent buyers each run a
three-gate probabilistic walk through the funnel, driven by a `requestAnimationFrame`
loop, rendered on a DPR-aware canvas, with hot-path data kept in refs and only
aggregates in React state. Its conversion rates are either curated defaults or derived
live from a real pipeline run's analytics, making the AI-vs-baseline gap something the
audience can watch unfold rather than just read.

---

*Generated from source analysis of `frontend/src/components/SimulationTab.jsx`.*
