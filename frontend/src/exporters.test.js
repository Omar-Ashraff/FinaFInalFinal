import { describe, it, expect } from 'vitest'
import { buildCopyRows, buildTargetingRows, buildBudgetRows } from './exporters'

const result = {
  strategies: [{ cluster_id: 0, persona_name: 'Lux', avg_cpl: 1000, total_budget: 120,
    budget_allocation: { Instagram: 80, LinkedIn: 40 }, est_leads: 10,
    content: { facebook_ad: 'FB', instagram_caption: 'IG', video_script: 'V', email_subject: 'E', whatsapp_message: 'W' } }],
  content: { content_library: [{ persona: 'Lux',
    targeting: { facebook: { interests: ['Golf'], custom_audiences: ['Web 90d'], age_range: '35-55', lookalike_source: 'buyers' },
                 google: { keywords: ['villa egypt'], negative_kws: ['rent'], match_types: 'phrase' },
                 linkedin: { job_titles: ['CEO'], industries: ['Finance'], seniority: ['C-Suite'] } },
    phase_copy: [{ phase: 'Awareness', headline: 'H', body: 'B', cta: 'C' }],
    whatsapp_sequence: [{ message_number: 1, type: 'intro', timing: 'Day 0', text: 'hi' }],
    instagram_variants: [{ variant: 'Luxury', caption: 'cap' }] }] },
  email_sequences: [{ persona: 'Lux', sequence: [{ type: 'introduction', day: 1, subject: 'S', body: 'B' }] }],
  campaign_plan: { ad_library: [] },
}

describe('buildCopyRows', () => {
  it('covers strategy copy, phase copy, whatsapp, instagram, emails', () => {
    const rows = buildCopyRows(result)
    const assets = rows.map(r => r.Asset)
    expect(assets).toContain('Facebook Ad')
    expect(assets).toContain('Phase Copy — Awareness')
    expect(assets).toContain('WhatsApp #1')
    expect(assets).toContain('Instagram Variant — Luxury')
    expect(assets).toContain('Email 1 — introduction')
    expect(rows.every(r => r.Persona === 'Lux')).toBe(true)
  })
})

describe('buildTargetingRows', () => {
  it('emits one platform/type/value per row (paste-ready)', () => {
    const rows = buildTargetingRows(result)
    expect(rows).toContainEqual({ Platform: 'Facebook', Segment: 'Lux', Type: 'Interest', Value: 'Golf' })
    expect(rows).toContainEqual({ Platform: 'Google', Segment: 'Lux', Type: 'Keyword', Value: 'villa egypt' })
    expect(rows).toContainEqual({ Platform: 'LinkedIn', Segment: 'Lux', Type: 'Job Title', Value: 'CEO' })
  })
})

describe('buildBudgetRows', () => {
  it('includes per-channel splits and a TOTAL row', () => {
    const rows = buildBudgetRows(result)
    expect(rows).toContainEqual({ Persona: 'Lux', Channel: 'Instagram', Budget_EGP: 80, Share_Pct: 67, Est_Leads_At_Benchmark_CPL: '' })
    expect(rows.at(-1).Persona).toBe('TOTAL')
    expect(rows.at(-1).Budget_EGP).toBe(120)
  })
})
