import { useState } from 'react'

const TABS = ['Installment Plan', 'ROI Calculator', 'Commission']

const inputStyle = {
  width: '100%',
  background: 'var(--bg)',
  border: '1px solid var(--border)',
  borderRadius: 3,
  padding: '9px 11px',
  fontSize: 13,
  color: 'var(--text-primary)',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
}

const labelStyle = {
  display: 'block',
  fontSize: 11,
  color: 'var(--text-muted)',
  marginBottom: 5,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
}

function ResultCard({ label, value, sub, highlight }) {
  return (
    <div
      style={{
        background: highlight ? 'var(--accent)' : 'var(--bg)',
        border: '1px solid var(--border)',
        borderRadius: 4,
        padding: '14px 16px',
      }}
    >
      <div
        style={{
          fontSize: 10,
          color: highlight ? 'rgba(255,255,255,0.75)' : 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.07em',
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 18,
          fontWeight: 700,
          color: highlight ? '#fff' : 'var(--text-primary)',
          fontFamily: "'Bebas Neue', sans-serif",
          letterSpacing: '0.04em',
        }}
      >
        {value}
      </div>
      {sub && (
        <div
          style={{
            fontSize: 10,
            color: highlight ? 'rgba(255,255,255,0.65)' : 'var(--text-muted)',
            marginTop: 3,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  )
}

function FieldGroup({ label, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={labelStyle}>{label}</label>
      {children}
    </div>
  )
}

function formatEGP(n) {
  if (!isFinite(n) || isNaN(n)) return '—'
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M EGP'
  if (Math.abs(n) >= 1_000) return (n / 1_000).toFixed(1) + 'K EGP'
  return n.toFixed(0) + ' EGP'
}

function formatPct(n) {
  if (!isFinite(n) || isNaN(n)) return '—'
  return n.toFixed(2) + '%'
}

function formatYears(n) {
  if (!isFinite(n) || isNaN(n) || n <= 0) return '—'
  return n.toFixed(1) + ' yrs'
}

// ── Installment Plan ──────────────────────────────────────────────────────────

function InstallmentPlan() {
  const [price, setPrice] = useState('3000000')
  const [downPct, setDownPct] = useState('20')
  const [years, setYears] = useState('5')
  const [rate, setRate] = useState('0')

  const p = parseFloat(price) || 0
  const dp = Math.min(Math.max(parseFloat(downPct) || 0, 0), 100)
  const y = Math.min(Math.max(parseInt(years) || 1, 1), 20)
  const r = parseFloat(rate) || 0

  const downAmount = p * (dp / 100)
  const loanAmount = p - downAmount
  const months = y * 12
  const monthlyRate = r / 12 / 100

  let monthly = 0
  if (loanAmount > 0) {
    if (r === 0) {
      monthly = loanAmount / months
    } else {
      const pmt =
        (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, months)) /
        (Math.pow(1 + monthlyRate, months) - 1)
      monthly = pmt
    }
  }

  const totalPaid = downAmount + monthly * months
  const totalInterest = totalPaid - p

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28, alignItems: 'start' }}>
      {/* Inputs */}
      <div>
        <FieldGroup label="Total Price (EGP)">
          <input
            style={inputStyle}
            type="number"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup label="Down Payment %">
          <input
            style={inputStyle}
            type="number"
            min="0"
            max="100"
            value={downPct}
            onChange={(e) => setDownPct(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup label="Term (Years)">
          <input
            style={inputStyle}
            type="number"
            min="1"
            max="20"
            value={years}
            onChange={(e) => setYears(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup label="Annual Interest Rate % (0 = developer/0%)">
          <input
            style={inputStyle}
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </FieldGroup>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, marginTop: 8 }}>
          Set interest rate to 0 for developer installment plans (equal monthly payments).
        </p>
      </div>

      {/* Results */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <ResultCard label="Down Payment" value={formatEGP(downAmount)} sub={`${dp}% of price`} />
        <ResultCard label="Loan Amount" value={formatEGP(loanAmount)} />
        <ResultCard label="Monthly Payment" value={formatEGP(monthly)} sub={`${months} months`} highlight />
        <ResultCard label="Total Paid" value={formatEGP(totalPaid)} />
        <ResultCard label="Total Interest" value={formatEGP(totalInterest)} sub={r === 0 ? 'No interest' : undefined} />
        <ResultCard label="Effective Rate" value={r === 0 ? '0%' : formatPct(r)} sub="Annual" />
      </div>
    </div>
  )
}

// ── ROI Calculator ────────────────────────────────────────────────────────────

function ROICalculator() {
  const [purchasePrice, setPurchasePrice] = useState('3000000')
  const [costsPct, setCostsPct] = useState('6')
  const [exitType, setExitType] = useState('rental')
  const [annualRent, setAnnualRent] = useState('180000')
  const [resalePrice, setResalePrice] = useState('4000000')
  const [holdYears, setHoldYears] = useState('3')

  const pp = parseFloat(purchasePrice) || 0
  const costs = Math.max(parseFloat(costsPct) || 0, 0)
  const totalInvestment = pp * (1 + costs / 100)

  let results = []
  if (exitType === 'rental') {
    const ar = parseFloat(annualRent) || 0
    const grossYield = pp > 0 ? (ar / pp) * 100 : 0
    const netYield = totalInvestment > 0 ? (ar / totalInvestment) * 100 : 0
    const payback = ar > 0 ? totalInvestment / ar : 0
    results = [
      { label: 'Total Investment', value: formatEGP(totalInvestment) },
      { label: 'Annual Rent', value: formatEGP(ar) },
      { label: 'Gross Yield', value: formatPct(grossYield), highlight: true },
      { label: 'Net Yield', value: formatPct(netYield), highlight: true },
      { label: 'Payback Period', value: formatYears(payback) },
    ]
  } else {
    const rsp = parseFloat(resalePrice) || 0
    const hy = Math.max(parseInt(holdYears) || 1, 1)
    const capitalGain = rsp - totalInvestment
    const roi = totalInvestment > 0 ? (capitalGain / totalInvestment) * 100 : 0
    const annualizedRoi =
      totalInvestment > 0 && hy > 0
        ? (Math.pow(1 + roi / 100, 1 / hy) - 1) * 100
        : 0
    results = [
      { label: 'Total Investment', value: formatEGP(totalInvestment) },
      { label: 'Capital Gain', value: formatEGP(capitalGain) },
      { label: 'Total ROI', value: formatPct(roi), highlight: true },
      { label: 'Annualized ROI', value: formatPct(annualizedRoi), highlight: true },
      { label: 'Hold Period', value: `${hy} yr${hy !== 1 ? 's' : ''}` },
    ]
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28, alignItems: 'start' }}>
      {/* Inputs */}
      <div>
        <FieldGroup label="Purchase Price (EGP)">
          <input
            style={inputStyle}
            type="number"
            min="0"
            value={purchasePrice}
            onChange={(e) => setPurchasePrice(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup label="Transaction Costs % (registration, agent, legal)">
          <input
            style={inputStyle}
            type="number"
            min="0"
            max="30"
            step="0.5"
            value={costsPct}
            onChange={(e) => setCostsPct(e.target.value)}
          />
        </FieldGroup>

        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>Exit Type</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {['rental', 'resale'].map((t) => (
              <button
                key={t}
                onClick={() => setExitType(t)}
                style={{
                  flex: 1,
                  background: exitType === t ? 'var(--accent)' : 'var(--bg-mid)',
                  color: exitType === t ? '#fff' : 'var(--text-muted)',
                  border: '1px solid var(--border)',
                  borderRadius: 3,
                  padding: '8px 0',
                  fontSize: 12,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  textTransform: 'capitalize',
                }}
              >
                {t === 'rental' ? 'Rental Income' : 'Resale'}
              </button>
            ))}
          </div>
        </div>

        {exitType === 'rental' ? (
          <FieldGroup label="Annual Rent (EGP)">
            <input
              style={inputStyle}
              type="number"
              min="0"
              value={annualRent}
              onChange={(e) => setAnnualRent(e.target.value)}
            />
          </FieldGroup>
        ) : (
          <>
            <FieldGroup label="Expected Resale Price (EGP)">
              <input
                style={inputStyle}
                type="number"
                min="0"
                value={resalePrice}
                onChange={(e) => setResalePrice(e.target.value)}
              />
            </FieldGroup>
            <FieldGroup label="Hold Period (Years)">
              <input
                style={inputStyle}
                type="number"
                min="1"
                max="30"
                value={holdYears}
                onChange={(e) => setHoldYears(e.target.value)}
              />
            </FieldGroup>
          </>
        )}
      </div>

      {/* Results */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {results.map((r) => (
          <ResultCard key={r.label} label={r.label} value={r.value} highlight={r.highlight} />
        ))}
      </div>
    </div>
  )
}

// ── Commission Calculator ─────────────────────────────────────────────────────

function CommissionCalc() {
  const [salePrice, setSalePrice] = useState('5000000')
  const [commRate, setCommRate] = useState('3')
  const [devShare, setDevShare] = useState('50')
  const [vatRate, setVatRate] = useState('14')

  const sp = parseFloat(salePrice) || 0
  const cr = parseFloat(commRate) || 0
  const ds = Math.min(Math.max(parseFloat(devShare) || 0, 0), 100)
  const vr = parseFloat(vatRate) || 0

  const totalCommission = sp * (cr / 100)
  const vatOnCommission = totalCommission * (vr / 100)
  const netCommission = totalCommission - vatOnCommission
  const developerShare = netCommission * (ds / 100)
  const agentShare = netCommission - developerShare

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28, alignItems: 'start' }}>
      {/* Inputs */}
      <div>
        <FieldGroup label="Sale Price (EGP)">
          <input
            style={inputStyle}
            type="number"
            min="0"
            value={salePrice}
            onChange={(e) => setSalePrice(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup label="Total Commission Rate %">
          <input
            style={inputStyle}
            type="number"
            min="0"
            max="20"
            step="0.25"
            value={commRate}
            onChange={(e) => setCommRate(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup label="Developer Share of Commission %">
          <input
            style={inputStyle}
            type="number"
            min="0"
            max="100"
            value={devShare}
            onChange={(e) => setDevShare(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup label="Sales Tax / VAT % (14% in Egypt)">
          <input
            style={inputStyle}
            type="number"
            min="0"
            max="30"
            value={vatRate}
            onChange={(e) => setVatRate(e.target.value)}
          />
        </FieldGroup>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, marginTop: 8 }}>
          VAT of 14% applies to commissions in Egypt. Adjust if different jurisdiction.
        </p>
      </div>

      {/* Results */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <ResultCard
          label="Gross Commission"
          value={formatEGP(totalCommission)}
          sub="Before tax"
        />
        <ResultCard
          label="VAT on Commission"
          value={formatEGP(vatOnCommission)}
          sub={`${vr}% VAT`}
        />
        <ResultCard
          label="Net Commission"
          value={formatEGP(netCommission)}
          sub="After tax"
          highlight
        />
        <ResultCard
          label="Developer Share"
          value={formatEGP(developerShare)}
          sub={`${ds}% of net`}
        />
        <ResultCard
          label="Agent Share"
          value={formatEGP(agentShare)}
          sub={`${100 - ds}% of net`}
          highlight
        />
        <ResultCard
          label="Effective Rate"
          value={formatPct(sp > 0 ? (agentShare / sp) * 100 : 0)}
          sub="Agent % of sale"
        />
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function FinancialTools() {
  const [activeTab, setActiveTab] = useState(0)

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* Header */}
      <div
        style={{
          fontFamily: "'Bebas Neue', sans-serif",
          fontSize: 22,
          color: 'var(--accent)',
          letterSpacing: '0.1em',
          marginBottom: 6,
        }}
      >
        FINANCIAL CALCULATORS
      </div>
      <p
        style={{
          fontSize: 12,
          color: 'var(--text-muted)',
          marginBottom: 24,
          lineHeight: 1.5,
        }}
      >
        Live calculators for installment plans, ROI analysis, and commission breakdowns.
      </p>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 0,
          borderBottom: '1px solid var(--border)',
          marginBottom: 28,
        }}
      >
        {TABS.map((tab, i) => (
          <button
            key={tab}
            onClick={() => setActiveTab(i)}
            style={{
              background: 'none',
              border: 'none',
              borderBottom: activeTab === i ? '2px solid var(--accent)' : '2px solid transparent',
              padding: '10px 20px',
              fontSize: 12,
              cursor: 'pointer',
              fontFamily: 'inherit',
              color: activeTab === i ? 'var(--accent)' : 'var(--text-muted)',
              fontWeight: activeTab === i ? 700 : 400,
              letterSpacing: '0.04em',
              marginBottom: -1,
              transition: 'color 0.15s',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 0 && <InstallmentPlan />}
        {activeTab === 1 && <ROICalculator />}
        {activeTab === 2 && <CommissionCalc />}
      </div>
    </div>
  )
}
