import { useEffect, useRef, useState } from 'react'
import styles from './Simulation.module.css'

// Used when no pipeline run exists yet — clearly labelled as sample data.
const SAMPLE_PAYLOAD = {
  segments: [
    { cluster_id: 0, name: 'Luxury Buyers',       unit_count: 18, priority_weight: 0.45, est_leads: 120, avg_cpl: 1000, channels: { Instagram: 80000, LinkedIn: 40000 } },
    { cluster_id: 1, name: 'Growing Families',    unit_count: 42, priority_weight: 0.35, est_leads: 150, avg_cpl: 500,  channels: { Facebook: 50000, WhatsApp: 25000 } },
    { cluster_id: 2, name: 'Young Professionals', unit_count: 30, priority_weight: 0.20, est_leads: 90,  avg_cpl: 450,  channels: { Facebook: 25000, TikTok: 15000 } },
  ],
  channels: { Instagram: 80000, LinkedIn: 40000, Facebook: 75000, WhatsApp: 25000, TikTok: 15000 },
  total_budget: 235000,
  assumptions: { base_conversion_rate: 0.06, weekly_spawn_share: 0.125 },
}

const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : (+v).toLocaleString(undefined, { maximumFractionDigits: d }))

export default function NetLogoSandbox({ simPayload, onApplyScenario }) {
  const frame = useRef(null)
  const [ready, setReady]           = useState(false)
  const [meta, setMeta]             = useState({ channels: [], segments: [] })
  const [metrics, setMetrics]       = useState(null)
  const [totalLeads, setTotalLeads] = useState(400)
  const [spawnRate, setSpawnRate]   = useState(4)
  const [snapshots, setSnapshots]   = useState([])
  const [applied, setApplied]       = useState(false)

  const usingSample = !simPayload?.segments?.length
  const payload = usingSample ? SAMPLE_PAYLOAD : simPayload

  const post = (msg) => frame.current?.contentWindow?.postMessage(msg, '*')
  const init = (leads = totalLeads, rate = spawnRate) =>
    post({ type: 'init', payload, totalLeads: leads, spawnRate: rate })

  useEffect(() => {
    const onMsg = (e) => {
      const d = e.data
      if (!d?.type) return
      if (d.type === 'ready') setReady(true)
      if (d.type === 'initialized') setMeta({ channels: d.channels, segments: d.segments })
      if (d.type === 'metrics') setMetrics(d)
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  // (Re)initialize the engine when it becomes ready AND whenever the payload
  // changes — e.g. the real campaign arriving from history after the sample
  // already loaded. Without this the legend updates but the model keeps
  // simulating the old data.
  useEffect(() => {
    if (ready) init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, simPayload])

  // Effective channel split under the model's current shift controls —
  // mirrors the model's effective-budget reporter exactly.
  const effectiveChannels = () => {
    const out = { ...payload.channels }
    if (!metrics) return out
    const names = meta.channels.length ? meta.channels : Object.keys(out)
    const idx = (label) => {
      const m = /^C(\d)$/.exec(label || '')
      return m ? +m[1] - 1 : -1
    }
    const fi = idx(metrics.shiftFrom), ti = idx(metrics.shiftTo)
    if (fi >= 0 && ti >= 0 && fi !== ti && fi < names.length && ti < names.length && metrics.shiftPct > 0) {
      const moved = (out[names[fi]] || 0) * (metrics.shiftPct / 100)
      out[names[fi]] = Math.round((out[names[fi]] || 0) - moved)
      out[names[ti]] = Math.round((out[names[ti]] || 0) + moved)
    }
    return out
  }

  const saveSnapshot = () => {
    if (!metrics) return
    setSnapshots(s => [...s.slice(-4), {
      label: `#${s.length + 1}`,
      mode: metrics.mode || '—',
      shift: metrics.shiftPct > 0 && metrics.shiftFrom !== 'none' && metrics.shiftTo !== 'none'
        ? `${metrics.shiftPct}% ${metrics.shiftFrom}→${metrics.shiftTo}` : 'none',
      absorbed: metrics.absorbed, cpr: metrics.cpr, wasted: metrics.wasted,
      channels: effectiveChannels(),
    }])
  }

  const inputStyle = { width: 90, textAlign: 'right', fontFamily: 'inherit', fontSize: 12, fontWeight: 700,
                       background: 'var(--bg)', color: 'var(--text-primary)', border: '1px solid var(--border)', borderRadius: 10, padding: '5px 8px' }

  return (
    <div>
      {/* Illustrative-model banner */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: 'rgba(245,158,11,0.08)',
                    border: '1px solid rgba(245,158,11,0.4)', borderLeft: '3px solid #F59E0B', padding: '10px 14px',
                    borderRadius: 10, marginBottom: 16, fontSize: 12.5, color: 'var(--text-secondary)' }}>
        <strong style={{ color: '#B45309' }}>Illustrative market model</strong>
        — explores trade-offs, not a forecast. Conversion assumptions are editable sliders.
        {usingSample && (
          <strong style={{ color: '#B45309' }}> Showing sample data — run the pipeline in the Demo tab to load your real campaign.</strong>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 20, alignItems: 'start' }}>
        {/* React control panel — drives the model via postMessage, no NetLogo editing */}
        <div className={styles.controls}>
          <div className={styles.group}>
            <div className={styles.groupTitle}>Model Assumptions</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Buyer leads (total)</span>
              <input type="number" min={50} max={2000} step={50} value={totalLeads} style={inputStyle}
                     onChange={e => setTotalLeads(Math.max(50, +e.target.value || 0))} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Spawn rate / tick</span>
              <input type="number" min={1} max={20} value={spawnRate} style={inputStyle}
                     onChange={e => setSpawnRate(Math.max(1, +e.target.value || 1))} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className={styles.runBtn} style={{ flex: 1 }} disabled={!ready}
                      onClick={() => init()}>
                Apply &amp; restart
              </button>
            </div>
            <button className="mkBtnGhost" style={{ width: '100%', marginTop: 8 }} disabled={!ready}
                    onClick={() => { setTotalLeads(400); setSpawnRate(4); init(400, 4) }}
                    title="Re-push the original sim_payload from your run">
              ⟲ Reset to my real campaign
            </button>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.5 }}>
              Press <strong>go</strong> inside the model to run it. Drag its sliders/choosers live —
              budget shifts, segment priority and AI vs Blanket targeting all change the outcome.
            </div>
          </div>

          <div className={styles.group}>
            <div className={styles.groupTitle}>Live Outcomes</div>
            {[['Inventory absorbed', metrics?.absorbed, '%', 1],
              ['Cost / reservation', metrics?.cpr, ' EGP', 0],
              ['Wasted-lead rate', metrics?.wasted, '%', 1],
              ['Reservations', metrics?.reservations, '', 0]].map(([label, v, suffix, d]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                <span style={{ color: 'var(--text-muted)' }}>{label}</span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{fmt(v, d)}{v != null ? suffix : ''}</span>
              </div>
            ))}
            <button className="mkBtnGhost" style={{ width: '100%', marginTop: 6 }} disabled={!metrics}
                    onClick={saveSnapshot}>
              ⊕ Save scenario snapshot
            </button>
          </div>

          <div className={styles.group}>
            <div className={styles.groupTitle}>Channel Legend (C1…)</div>
            {(meta.channels.length ? meta.channels : Object.keys(payload.channels)).map((c, i) => (
              <div key={c} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3 }}>
                <span style={{ color: 'var(--text-secondary)' }}><strong>C{i + 1}</strong> {c}</span>
                <span style={{ color: 'var(--text-muted)' }}>{fmt(payload.channels[c])} EGP</span>
              </div>
            ))}
          </div>

          <div className={styles.group}>
            <div className={styles.groupTitle}>Segment Legend (S1…)</div>
            {(meta.segments.length ? meta.segments : payload.segments.map(s => s.name)).map((s, i) => (
              <div key={s} style={{ fontSize: 11.5, marginBottom: 3, color: 'var(--text-secondary)' }}>
                <strong>S{i + 1}</strong> {s}
                <span style={{ color: 'var(--text-muted)' }}> · {payload.segments[i]?.unit_count ?? '—'} units</span>
              </div>
            ))}
          </div>
        </div>

        {/* The model itself */}
        <iframe
          ref={frame}
          src="/netlogo/adapter.html"
          title="NetLogo market sandbox"
          style={{ width: '100%', height: 680, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-card)' }}
        />
      </div>

      {/* Scenario comparison table */}
      {snapshots.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div className={styles.groupTitle} style={{ marginBottom: 8 }}>Scenario Comparison</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr>
                  {['#', 'Mode', 'Budget shift', 'Absorbed %', 'Cost/res (EGP)', 'Wasted %'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', borderBottom: '2px solid var(--border)',
                                         color: 'var(--text-muted)', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {snapshots.map((s, i) => (
                  <tr key={i} style={{ background: i % 2 === 0 ? 'var(--bg-card)' : 'transparent' }}>
                    <td style={{ padding: '6px 10px', fontWeight: 700 }}>{s.label}</td>
                    <td style={{ padding: '6px 10px' }}>{s.mode}</td>
                    <td style={{ padding: '6px 10px' }}>{s.shift}</td>
                    <td style={{ padding: '6px 10px', fontWeight: 700, color: 'var(--accent)' }}>{fmt(s.absorbed, 1)}</td>
                    <td style={{ padding: '6px 10px' }}>{fmt(s.cpr)}</td>
                    <td style={{ padding: '6px 10px', color: s.wasted > 50 ? '#F87171' : 'inherit' }}>{fmt(s.wasted, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STRETCH: close the loop back into the plan */}
      {onApplyScenario && !usingSample && (
        <div style={{ marginTop: 20, border: '1px dashed rgba(245,158,11,0.6)', borderRadius: 10, padding: '14px 16px', background: 'rgba(245,158,11,0.04)' }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#B45309', marginBottom: 6 }}>
            ⚗ EXPERIMENTAL — APPLY SCENARIO TO PLAN
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.5 }}>
            Found a budget split you prefer? This writes the model's current effective channel split back into your
            plan's budget allocation (as a user override) — budget.csv and the PDF will use it. The app works fully without this.
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="mkBtnPrimary" style={{ padding: '8px 16px' }}
                    disabled={!metrics}
                    onClick={async () => { await onApplyScenario(effectiveChannels()); setApplied(true) }}>
              Apply this scenario to my plan
            </button>
            {applied && (
              <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                ✓ Plan updated — budget.csv and the PDF now use this split. Open the Demo tab to
                "Regenerate copy with these changes" for the new emphasis.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
