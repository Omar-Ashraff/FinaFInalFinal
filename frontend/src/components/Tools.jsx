import { useState } from 'react'
import LeadCRM from './LeadCRM'
import UnitManager from './UnitManager'
import FinancialTools from './FinancialTools'
import CampaignTracker from './CampaignTracker'
import ContentCalendar from './ContentCalendar'

const TOOLS = [
  {
    key: 'crm',
    icon: '👥',
    title: 'CRM Pipeline',
    desc: 'Track leads through sales stages from awareness to sale.',
  },
  {
    key: 'units',
    icon: '🏢',
    title: 'Unit Inventory',
    desc: 'Manage property units, availability and status.',
  },
  {
    key: 'financial',
    icon: '📊',
    title: 'Financial Calculators',
    desc: 'Installment plans, ROI, commission calculations.',
  },
  {
    key: 'tracker',
    icon: '📈',
    title: 'Campaign Tracker',
    desc: 'Compare AI-projected vs actual weekly campaign performance.',
  },
  {
    key: 'calendar',
    icon: '📅',
    title: 'Content Calendar',
    desc: 'Visual week-by-week campaign content schedule.',
  },
]

const COMPONENT_MAP = {
  crm: LeadCRM,
  units: UnitManager,
  financial: FinancialTools,
  tracker: CampaignTracker,
  calendar: ContentCalendar,
}

export default function Tools() {
  const [activeTool, setActiveTool] = useState(null)
  const [hoveredCard, setHoveredCard] = useState(null)

  if (activeTool) {
    const ActiveComponent = COMPONENT_MAP[activeTool]
    return (
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '80px 24px 80px' }}>
        <button
          onClick={() => setActiveTool(null)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            fontSize: 12,
            cursor: 'pointer',
            fontFamily: 'inherit',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginBottom: 24,
            padding: 0,
            letterSpacing: '0.04em',
          }}
        >
          ← Back to Tools
        </button>
        {activeTool === 'crm' && <LeadCRM />}
        {activeTool === 'units' && <UnitManager />}
        {activeTool === 'financial' && <FinancialTools />}
        {activeTool === 'tracker' && <CampaignTracker />}
        {activeTool === 'calendar' && <ContentCalendar />}
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '80px 24px 60px' }}>
      <div
        style={{
          fontFamily: "'Bebas Neue', sans-serif",
          fontSize: 28,
          color: 'var(--accent)',
          letterSpacing: '0.1em',
        }}
      >
        TOOLS
      </div>
      <p
        style={{
          color: 'var(--text-muted)',
          fontSize: 13,
          marginBottom: 40,
          marginTop: 6,
          lineHeight: 1.5,
        }}
      >
        Real estate management tools that complement the AI pipeline.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: 20,
        }}
      >
        {TOOLS.map((tool) => (
          <div
            key={tool.key}
            onMouseEnter={() => setHoveredCard(tool.key)}
            onMouseLeave={() => setHoveredCard(null)}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderTop: '3px solid var(--accent)',
              borderRadius: 4,
              padding: '24px 20px',
              cursor: 'pointer',
              transition: 'box-shadow 0.2s',
              boxShadow:
                hoveredCard === tool.key
                  ? '0 4px 20px rgba(0,0,0,0.10)'
                  : 'none',
            }}
          >
            <div style={{ fontSize: 28, marginBottom: 12 }}>{tool.icon}</div>
            <div
              style={{
                fontFamily: "'Bebas Neue', sans-serif",
                fontSize: 18,
                letterSpacing: '0.08em',
                color: 'var(--text-primary)',
                marginBottom: 8,
              }}
            >
              {tool.title}
            </div>
            <div
              style={{
                fontSize: 12,
                color: 'var(--text-muted)',
                lineHeight: 1.6,
                marginBottom: 20,
              }}
            >
              {tool.desc}
            </div>
            <button
              onClick={() => setActiveTool(tool.key)}
              style={{
                background: 'var(--accent)',
                color: '#fff',
                border: 'none',
                borderRadius: 3,
                padding: '8px 16px',
                fontSize: 12,
                cursor: 'pointer',
                fontFamily: 'inherit',
                letterSpacing: '0.05em',
              }}
            >
              Open →
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
