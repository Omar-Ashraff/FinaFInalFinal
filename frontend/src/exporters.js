/** Pure CSV row builders — operate on the (possibly user-edited) result JSON. */

export function buildCopyRows(result) {
  const rows = []
  for (const s of result.strategies || []) {
    const c = s.content || {}
    const map = { facebook_ad: 'Facebook Ad', instagram_caption: 'Instagram Caption',
                  video_script: 'Video Script', email_subject: 'Email Subject', whatsapp_message: 'WhatsApp Message' }
    for (const [k, label] of Object.entries(map))
      if (c[k]) rows.push({ Persona: s.persona_name, Asset: label, Phase: '', Text: c[k] })
  }
  for (const lib of result.content?.content_library || []) {
    for (const p of lib.phase_copy || [])
      rows.push({ Persona: lib.persona, Asset: `Phase Copy — ${p.phase}`, Phase: p.phase,
                  Text: [p.headline, p.body, p.cta].filter(Boolean).join(' | ') })
    for (const m of lib.whatsapp_sequence || [])
      rows.push({ Persona: lib.persona, Asset: `WhatsApp #${m.message_number}`, Phase: m.timing || '', Text: m.text })
    for (const v of lib.instagram_variants || [])
      rows.push({ Persona: lib.persona, Asset: `Instagram Variant — ${v.variant}`, Phase: '', Text: v.caption })
  }
  for (const seq of result.email_sequences || [])
    (seq.sequence || seq.emails || []).forEach((e, i) =>
      rows.push({ Persona: seq.persona, Asset: `Email ${i + 1} — ${e.type}`, Phase: `Day ${e.day ?? ''}`,
                  Text: [e.subject, e.body].filter(Boolean).join(' | ') }))
  return rows
}

export function buildTargetingRows(result) {
  const rows = []
  for (const lib of result.content?.content_library || []) {
    const t = lib.targeting || {}
    for (const v of t.facebook?.interests || []) rows.push({ Platform: 'Facebook', Segment: lib.persona, Type: 'Interest', Value: v })
    for (const v of t.facebook?.custom_audiences || []) rows.push({ Platform: 'Facebook', Segment: lib.persona, Type: 'Custom Audience', Value: v })
    if (t.facebook?.age_range) rows.push({ Platform: 'Facebook', Segment: lib.persona, Type: 'Age Range', Value: t.facebook.age_range })
    for (const v of t.google?.keywords || []) rows.push({ Platform: 'Google', Segment: lib.persona, Type: 'Keyword', Value: v })
    for (const v of t.google?.negative_kws || []) rows.push({ Platform: 'Google', Segment: lib.persona, Type: 'Negative Keyword', Value: v })
    for (const v of t.linkedin?.job_titles || []) rows.push({ Platform: 'LinkedIn', Segment: lib.persona, Type: 'Job Title', Value: v })
    for (const v of t.linkedin?.industries || []) rows.push({ Platform: 'LinkedIn', Segment: lib.persona, Type: 'Industry', Value: v })
    for (const v of t.linkedin?.seniority || []) rows.push({ Platform: 'LinkedIn', Segment: lib.persona, Type: 'Seniority', Value: v })
  }
  return rows
}

export function buildBudgetRows(result) {
  const rows = []
  let grand = 0
  for (const s of result.strategies || []) {
    const total = Object.values(s.budget_allocation || {}).reduce((a, b) => a + b, 0) || 1
    for (const [ch, amt] of Object.entries(s.budget_allocation || {}))
      rows.push({ Persona: s.persona_name, Channel: ch, Budget_EGP: amt,
                  Share_Pct: Math.round((amt / total) * 100), Est_Leads_At_Benchmark_CPL: '' })
    rows.push({ Persona: s.persona_name, Channel: 'SUBTOTAL', Budget_EGP: s.total_budget || total,
                Share_Pct: 100, Est_Leads_At_Benchmark_CPL: s.est_leads ?? '' })
    grand += s.total_budget || total
  }
  rows.push({ Persona: 'TOTAL', Channel: '', Budget_EGP: grand, Share_Pct: '',
              Est_Leads_At_Benchmark_CPL: (result.strategies || []).reduce((a, s) => a + (s.est_leads || 0), 0) })
  return rows
}
