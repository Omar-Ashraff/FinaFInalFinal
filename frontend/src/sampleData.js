export function exportToCSV(rows, filename) {
  if (!rows || rows.length === 0) return
  const headers = Object.keys(rows[0])
  const lines = [
    headers.join(','),
    ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}

export const SAMPLE_RESULT = {
  clusters: [
    { id: 1, label: 'Luxury High-Rise', unit_count: 287, centroid: { avg_price: 8500000, avg_price_psm: 42000 }, silhouette_score: 0.68 },
    { id: 2, label: 'Mid-Range Family', unit_count: 412, centroid: { avg_price: 3200000, avg_price_psm: 22000 } },
    { id: 3, label: 'Young Professional', unit_count: 334, centroid: { avg_price: 1800000, avg_price_psm: 18000 } },
    { id: 4, label: 'Premium Investor', unit_count: 167, centroid: { avg_price: 5500000, avg_price_psm: 35000 } },
  ],
  personas: [
    { name: 'Ahmed Al-Mansouri', age_range: '38–55', income_level: 'Ultra High Net Worth', description: 'Senior executive seeking a prestigious address. Driven by status, investment security, and lifestyle differentiation.', budget_range: '6M–12M EGP', messaging_angle: 'Own the skyline. Live above the city.', motivations: ['Status symbol', 'Capital appreciation', 'Premium lifestyle'], preferred_channels: ['LinkedIn', 'Instagram', 'Google'] },
    { name: 'Hana & Tarek Fouad', age_range: '30–45', income_level: 'Upper Middle Class', description: 'Young family seeking a spacious, safe community with schools, parks, and family-oriented amenities.', budget_range: '2.5M–4M EGP', messaging_angle: 'Where your family grows.', motivations: ['School proximity', 'Safety & community', 'Ready by 2026'], preferred_channels: ['Facebook', 'YouTube', 'WhatsApp'] },
    { name: 'Nour El-Din Khalil', age_range: '26–35', income_level: 'Upper Middle Class', description: 'Ambitious first-time buyer attracted by installment plans, modern design, and proximity to work hubs.', budget_range: '1.5M–2.5M EGP', messaging_angle: 'Your first home. Smarter than you think.', motivations: ['Installment plans', 'Smart home features', 'Career-adjacent'], preferred_channels: ['Instagram', 'TikTok', 'Google'] },
    { name: 'Investor Collective', age_range: '40–60', income_level: 'High Net Worth', description: 'ROI-driven investor targeting high-yield rental units. Focused on price/sqm, yield potential, and developer track record.', budget_range: '4M–7M EGP', messaging_angle: 'Capital that works while you sleep.', motivations: ['High rental yield', 'Capital appreciation', 'Developer track record'], preferred_channels: ['LinkedIn', 'Facebook', 'Email'] },
  ],
  strategies: [
    { persona_name: 'Ahmed Al-Mansouri', total_budget: 2437500, est_leads: 366, channels: ['LinkedIn','Instagram','Google','Premium OOH'], budget_allocation: { LinkedIn: 853000, Instagram: 926000, Google: 512000, 'Premium OOH': 146000 }, market_research: { location: 'New Cairo / Maadi', demand_trend: 'Strong upward, +18% YoY for luxury segment', avg_price_psm: 40000, competitive_advantage: '10% below comparable luxury offerings with superior finishes', top_competitors: ['SODIC', 'Mountain View', 'Palm Hills'], demand_drivers: ['Limited luxury inventory', 'Embassy relocation demand', 'Dollar-pegged buyers'] }, messaging: { emotional: 'Prestige and exclusivity in an address that speaks for you', rational: '10% below market price per sqm with premium finishes', lifestyle: 'Rooftop infinity pool, concierge service, branded lobby' }, research: { competitor_analysis: [{ competitor: 'SODIC West', their_psm: 45000, our_psm: 40000, pricing_gap: '11% cheaper', positioning: 'Premium community', their_weakness: 'Delayed delivery, limited luxury units' },{ competitor: 'Mountain View iCity', their_psm: 38000, our_psm: 40000, pricing_gap: '5% higher', positioning: 'Smart community', their_weakness: 'Less premium finishes' }], channel_benchmarks: [{ channel: 'LinkedIn', avg_cpl: 2800, avg_ctr: '1.2%', lead_quality: 'Very High' },{ channel: 'Instagram', avg_cpl: 1600, avg_ctr: '2.4%', lead_quality: 'High' },{ channel: 'Google Search', avg_cpl: 1200, avg_ctr: '3.1%', lead_quality: 'High' }], timing_windows: { Awareness: { best_days: 'Thursday–Friday', best_hours: '8–10 PM', rationale: 'Executives review content late evening before weekend' }, Consideration: { best_days: 'Monday–Wednesday', best_hours: '12–2 PM', rationale: 'Lunch-hour research on property decisions' } }, research_narrative: 'The luxury real estate segment in New Cairo is experiencing constrained supply against rising demand from corporate relocators and dollar-pegged buyers. Our pricing position at 10% below SODIC West creates a compelling entry point.' } },
    { persona_name: 'Hana & Tarek Fouad', total_budget: 1318000, est_leads: 527, channels: ['Facebook','YouTube','WhatsApp','Google'], budget_allocation: { Facebook: 606000, YouTube: 330000, WhatsApp: 119000, Google: 263000 }, market_research: { location: '6th of October / Sheikh Zayed', demand_trend: 'Steady with seasonal spikes during school enrollment', avg_price_psm: 20000, competitive_advantage: 'Ready compound with existing school and club house', top_competitors: ['Zed Park', 'Westown', 'Hyde Park'], demand_drivers: ['School-adjacent communities', 'Gated security', 'Delivery within 18 months'] }, messaging: { emotional: 'A neighborhood where your kids grow up safe and happy', rational: 'Spacious 3-bed unit, 10% down payment, 8-year plan', lifestyle: 'Pool, playground, 24/7 security, neighborhood park' }, research: { competitor_analysis: [{ competitor: 'Zed Park', their_psm: 22000, our_psm: 20000, pricing_gap: '9% cheaper', positioning: 'Family community', their_weakness: 'No school on-site' }], channel_benchmarks: [{ channel: 'Facebook', avg_cpl: 800, avg_ctr: '3.2%', lead_quality: 'Medium-High' },{ channel: 'YouTube', avg_cpl: 600, avg_ctr: '1.8%', lead_quality: 'Medium' }], timing_windows: { Awareness: { best_days: 'Friday–Saturday', best_hours: '7–9 PM', rationale: 'Family browsing time on weekends' } }, research_narrative: 'Family-segment demand in 6th of October correlates strongly with school enrollment seasons. Early-phase targeting before these windows maximizes conversion efficiency.' } },
    { persona_name: 'Nour El-Din Khalil', total_budget: 601000, est_leads: 408, channels: ['Instagram','TikTok','Google'], budget_allocation: { Instagram: 271000, TikTok: 180000, Google: 150000 }, market_research: { location: 'New Administrative Capital', demand_trend: 'Rising sharply, +34% YoY for first-time buyers', avg_price_psm: 17000, competitive_advantage: 'Lowest entry price with smart home features', top_competitors: ['IL Bosco', 'Midtown Solo', 'Entrada'], demand_drivers: ['Government relocation incentives', 'Metro line extension', 'Young professional migration'] }, messaging: { emotional: 'Your first home is a statement about who you are becoming', rational: '10% down, 8-year installment plan, ready 2026', lifestyle: 'Smart home tech, coworking space, rooftop garden' }, research: { competitor_analysis: [{ competitor: 'IL Bosco', their_psm: 19000, our_psm: 17000, pricing_gap: '10.5% cheaper', positioning: 'Young professional lifestyle', their_weakness: 'Longer payment period required' }], channel_benchmarks: [{ channel: 'Instagram', avg_cpl: 650, avg_ctr: '4.1%', lead_quality: 'Medium' },{ channel: 'TikTok', avg_cpl: 420, avg_ctr: '5.8%', lead_quality: 'Low-Medium' }], timing_windows: { Awareness: { best_days: 'Thursday–Sunday', best_hours: '9 PM–12 AM', rationale: 'Young professionals browse social media late evening' } }, research_narrative: 'The New Administrative Capital is becoming the primary destination for first-time buyers under 35 due to government relocation incentives and competitive pricing.' } },
    { persona_name: 'Investor Collective', total_budget: 918500, est_leads: 298, channels: ['LinkedIn','Facebook','Email'], budget_allocation: { LinkedIn: 404000, Facebook: 321000, Email: 193000 }, market_research: { location: 'North Coast / Ain Sokhna', demand_trend: 'Strong investor demand, 8–12% annual yield on coastal units', avg_price_psm: 32000, competitive_advantage: 'Developer track record with 3 delivered projects', top_competitors: ['Marassi', 'Hacienda Bay', 'Sidi Abdel Rahman'], demand_drivers: ['Tourism recovery', 'Short-term rental platforms', 'EGP depreciation hedge'] }, messaging: { emotional: 'Make your portfolio work harder than you do', rational: '8–12% rental yield, flexible payment, fully managed', lifestyle: 'Beachfront, fully furnished, managed rental pool' }, research: { competitor_analysis: [{ competitor: 'Marassi', their_psm: 38000, our_psm: 32000, pricing_gap: '15.8% cheaper', positioning: 'Premium coastal', their_weakness: 'High entry price, limited ROI documentation' }], channel_benchmarks: [{ channel: 'LinkedIn', avg_cpl: 2400, avg_ctr: '1.5%', lead_quality: 'High' },{ channel: 'Email', avg_cpl: 1800, avg_ctr: '18%', lead_quality: 'Very High' }], timing_windows: { Consideration: { best_days: 'Monday–Tuesday', best_hours: '10 AM–12 PM', rationale: 'Investors review financial decisions at start of work week' } }, research_narrative: 'Coastal investment properties are attracting increasing interest as a hedge against currency depreciation, with rental yields of 8–12% making them compelling versus savings instruments.' } },
  ],
  campaign_plan: {
    total_weeks: 8, total_est_leads: 1599, total_budget: 5275000, total_units_planned: 1200,
    executive_summary: {
      headline: 'MARKESTATE 8-WEEK INTEGRATED CAMPAIGN',
      overview: 'A data-driven, persona-segmented campaign targeting four distinct buyer profiles across six digital and traditional channels. Luxury and investor segments are prioritized in weeks 1–3 for immediate pipeline generation, then broadened to family and young professional segments through weeks 4–8 for sustained lead flow.',
      key_insight: 'Luxury buyers respond 3× faster when LinkedIn ads precede Instagram retargeting within 48 hours — sequencing matters more than volume.',
      recommended_budget_split: '46% Luxury · 25% Family · 11% Young Professional · 17% Investor',
      risk_mitigation: 'Rule-based fallback ensures all copy runs even during LLM API outages. Weekly plan auto-adjusts if KPIs lag by >20%.',
      success_metrics: ['280+ total qualified leads by Week 8', '12+ luxury unit reservations', '22+ family unit reservations', '8%+ overall pipeline conversion rate'],
    },
    phases: [
      { phase: 'Awareness',     weeks: [1,2,3],   goal: 'Top-of-funnel reach across all 4 personas',       channels: ['LinkedIn','Instagram','Facebook','TikTok'] },
      { phase: 'Consideration', weeks: [4,5,6],   goal: 'Retargeting, site visits, WhatsApp nurture',       channels: ['Instagram','Google','WhatsApp','Email'] },
      { phase: 'Decision',      weeks: [7,8],     goal: 'Conversion push, limited offer urgency',           channels: ['WhatsApp','Email','Google','LinkedIn'] },
    ],
    weekly_plan: [
      { week: 1, phase: 'Awareness',     theme: 'Launch — Establish Presence',       creative_brief: 'Cinematic property showcase focused on luxury and lifestyle. Hero video launch on Instagram and LinkedIn.', action_items: ['Launch hero video ad on Instagram and LinkedIn','Set up Facebook family segment audience','Activate Google branded search campaigns','Deploy WhatsApp broadcast to existing database'], strategies: [{ persona: 'Ahmed Al-Mansouri', budget: 406000, kpi: '61 leads', channels: ['LinkedIn','Instagram'], objective: 'Brand awareness among C-suite', ad_copy_note: 'Luxury lifestyle headline, prestige focus' },{ persona: 'Hana & Tarek Fouad', budget: 264000, kpi: '106 leads', channels: ['Facebook','YouTube'], objective: 'Community awareness', ad_copy_note: 'Family safety and school proximity' }] },
      { week: 2, phase: 'Awareness',     theme: 'Social Proof — Project Credibility', creative_brief: 'Developer track record content, past project delivery testimonials, community walkthroughs.', action_items: ['Publish testimonial video series','Run lookalike audience expansion','A/B test headline variants'], strategies: [{ persona: 'Ahmed Al-Mansouri', budget: 406000, kpi: '55 leads', channels: ['LinkedIn','Instagram'], objective: 'Developer credibility', ad_copy_note: 'Track record and past delivery' },{ persona: 'Investor Collective', budget: 306000, kpi: '99 leads', channels: ['LinkedIn','Email'], objective: 'ROI case study distribution', ad_copy_note: 'Yield metrics and capital appreciation' }] },
      { week: 3, phase: 'Awareness',     theme: 'Scale — Maximum Reach',             creative_brief: 'Broad reach push targeting all four personas simultaneously with persona-specific creatives.', action_items: ['Launch TikTok campaign for Young Professional segment','Scale Facebook family budget by 30%','Activate Display retargeting for website visitors'], strategies: [{ persona: 'Nour El-Din Khalil', budget: 301000, kpi: '204 leads', channels: ['TikTok','Instagram'], objective: 'First-time buyer awareness', ad_copy_note: 'Installment plan, modern design' },{ persona: 'Hana & Tarek Fouad', budget: 264000, kpi: '106 leads', channels: ['Facebook','YouTube'], objective: 'Community lifestyle content', ad_copy_note: 'Safety, schools, green spaces' }] },
      { week: 4, phase: 'Consideration', theme: 'Retarget & Nurture',                creative_brief: 'Warm audience retargeting with social proof and site visit CTAs. Activate WhatsApp drip sequences.', action_items: ['Launch retargeting for website visitors','Send first WhatsApp drip message to all leads','Activate Google Display remarketing'], strategies: [{ persona: 'Ahmed Al-Mansouri', budget: 406000, kpi: '46 leads', channels: ['LinkedIn','Instagram'], objective: 'Site visit conversions', ad_copy_note: 'Private tour invitation, exclusivity' },{ persona: 'Hana & Tarek Fouad', budget: 264000, kpi: '106 leads', channels: ['Facebook','WhatsApp'], objective: 'Weekend tour bookings', ad_copy_note: 'Family tour invitation, school visit' }] },
      { week: 5, phase: 'Consideration', theme: 'Deep Engagement',                   creative_brief: 'Virtual tour content, 3D walkthroughs, unit comparison ads.', action_items: ['Deploy virtual tour video ads','Launch unit comparison carousel on Facebook','Send second WhatsApp drip sequence'], strategies: [{ persona: 'Nour El-Din Khalil', budget: 300000, kpi: '204 leads', channels: ['Instagram','Google'], objective: 'Virtual tour views', ad_copy_note: 'Smart home features, modern lifestyle' },{ persona: 'Investor Collective', budget: 306000, kpi: '99 leads', channels: ['LinkedIn','Email'], objective: 'ROI calculator engagement', ad_copy_note: 'Yield analysis, investment calculator' }] },
      { week: 6, phase: 'Consideration', theme: 'Sales Enablement Push',             creative_brief: 'Payment plan highlights, financing options, early-bird pricing messaging across all channels.', action_items: ['Publish payment plan explainer video','Launch Google Search for financing keywords','Activate lead scoring for high-intent visitors'], strategies: [{ persona: 'Ahmed Al-Mansouri', budget: 406000, kpi: '46 leads', channels: ['LinkedIn','Instagram'], objective: 'High-intent lead qualification', ad_copy_note: 'Limited units, private viewing offer' },{ persona: 'Hana & Tarek Fouad', budget: 264000, kpi: '106 leads', channels: ['Facebook','Google'], objective: 'Payment plan awareness', ad_copy_note: '10% down, 8-year plan emphasis' }] },
      { week: 7, phase: 'Decision',      theme: 'Urgency & Scarcity',                creative_brief: 'Last units messaging, price increase warnings, testimonials from recent buyers, limited-time offers.', action_items: ['Launch countdown timer ads','Send urgency WhatsApp message to warm leads','Deploy retargeting with "X units remaining" creative'], strategies: [{ persona: 'Ahmed Al-Mansouri', budget: 406000, kpi: '18 reservations', channels: ['LinkedIn','WhatsApp'], objective: 'Reservation conversion', ad_copy_note: '3 luxury units remaining, final price' },{ persona: 'Hana & Tarek Fouad', budget: 264000, kpi: '34 reservations', channels: ['Facebook','WhatsApp'], objective: 'Family unit reservations', ad_copy_note: '14 units left, end-of-month pricing' }] },
      { week: 8, phase: 'Decision',      theme: 'Close & Convert',                   creative_brief: 'Final push with maximum budget concentration on highest-intent leads. Direct sales team activation.', action_items: ['Activate sales team direct outreach to all hot leads','Send final WhatsApp urgency sequence','Run 48-hour closing offer across all channels'], strategies: [{ persona: 'Ahmed Al-Mansouri', budget: 407500, kpi: '28 reservations', channels: ['LinkedIn','WhatsApp','Email'], objective: 'Final reservation close', ad_copy_note: 'Last opportunity at launch price' },{ persona: 'Investor Collective', budget: 306500, kpi: '16 reservations', channels: ['Email','LinkedIn'], objective: 'Investor commitment', ad_copy_note: 'Final yield projection, secure now' }] },
    ],
    ad_library: [
      { persona: 'Ahmed Al-Mansouri', total_budget: 2437500, est_leads: 366, channels: ['LinkedIn','Instagram','Google','Premium OOH'], messaging: { emotional: 'Prestige and exclusivity', rational: '10% below market price per sqm', lifestyle: 'Rooftop infinity pool, concierge service' }, facebook_ad: 'Some addresses are earned. Yours is ready.\n\nIntroducing the pinnacle of New Cairo living — where panoramic city views meet curated luxury finishes.\n\n✓ Starting from 6.2M EGP\n✓ 10% below comparable luxury offerings\n✓ Private pool · Concierge · Smart home\n\nBook your private tour →', instagram_caption: "The city doesn't impress you. It performs for you. 🏙️\n\nA rare collection of luxury residences in New Cairo.\n\n→ 6.2M EGP entry price\n→ Sea & city views available\n→ Limited units. Private viewings only.\n\nDrop \"TOUR\" in DMs. 🗝️\n\n#LuxuryLiving #NewCairo #MarkestateLuxury", video_script: "SCENE 1 [0:00–0:08]: Aerial drone over Cairo skyline at golden hour. VO: \"There are places you visit. Then there's the place you come home to.\"\nSCENE 2 [0:08–0:25]: Interior shots — marble lobby, infinity pool, floor-to-ceiling windows. VO: \"Crafted for those who don't settle.\"\nSCENE 3 [0:40–1:00]: CTA overlay. TEXT: \"Private Tours Now Open. Starting 6.2M EGP.\"", email_subject: 'Private Invitation: Exclusive Residences in New Cairo — Limited Viewings', whatsapp_message: "Good evening,\n\nYou've been selected for an exclusive preview of our luxury collection in New Cairo — residences starting at 6.2M EGP with private concierge and rooftop infinity pool.\n\nOnly 12 units remain. Reply \"YES\" to reserve your slot. 🗝️" },
      { persona: 'Hana & Tarek Fouad', total_budget: 1318000, est_leads: 527, channels: ['Facebook','YouTube','WhatsApp','Google'], messaging: { emotional: 'Where your children will grow up happy', rational: '10% down, 8-year installment', lifestyle: 'Compound with pool, playground, school' }, facebook_ad: 'Give your family the neighborhood they deserve. 🌿\n\nSpacious 3-bedroom apartments in a fully-gated compound — starting at 2.8M EGP.\n\n✓ 10% down payment\n✓ 8-year installment plan\n✓ Ready by 2026\n✓ 24/7 security\n\nBook a family viewing this weekend →', instagram_caption: 'Home is where your kids feel safe, your garden is green, and the neighbors know your name. 🏡\n\n3-bed units from 2.8M EGP · On-site school · Community pool\n\nTap the link to see available units. 👨‍👩‍👧‍👦\n\n#FamilyHome #SheikhZayed #CompoundLiving', video_script: "SCENE 1 [0:00–0:12]: Kids playing in compound playground. VO: \"Every parent wants the same thing.\"\nSCENE 2 [0:12–0:28]: Family dinner in spacious kitchen. VO: \"Space to grow. Room to breathe.\"\nSCENE 4 [0:50–1:00]: CTA. TEXT: \"From 2.8M EGP · 10% Down · Book Now\"", email_subject: "Your Family's New Home in Sheikh Zayed — From 2.8M EGP", whatsapp_message: "Hi! 👋\n\nWe have a special offer for families: 3-bedroom apartments in our Sheikh Zayed compound starting at 2.8M EGP with only 10% down.\n\nThe compound has an on-site school, pool, and 24/7 security.\n\nWant to schedule a weekend family tour? 🏡" },
      { persona: 'Nour El-Din Khalil', total_budget: 601000, est_leads: 408, channels: ['Instagram','TikTok','Google'], messaging: { emotional: 'Your first home is a statement', rational: '10% down, 8-year plan, ready 2026', lifestyle: 'Smart home, coworking space, rooftop' }, facebook_ad: "Your first home shouldn't be a compromise. 🏠\n\nModern apartments in the New Administrative Capital from 1.6M EGP.\n\n✓ 10% down payment\n✓ Smart home technology included\n✓ Ready by 2026\n\nLearn more →", instagram_caption: "2026 is your year. Make it count. ✨\n\nFirst home in the New Administrative Capital:\n→ From 1.6M EGP\n→ 10% down\n→ Smart home included\n\nSwipe for a tour → Link in bio.\n\n#FirstHome #NAC #SmartLiving", video_script: "SCENE 1 [0:00–0:08]: Young professional arriving at sleek building. VO: \"Your first home says everything about where you're headed.\"\nSCENE 2 [0:08–0:25]: Smart home features, coworking lounge, rooftop garden.\nSCENE 4 [0:50–1:00]: CTA. TEXT: \"From 1.6M EGP · New Capital · Book Tour\"", email_subject: 'Your First Home in the New Capital — From 1.6M EGP', whatsapp_message: "Hey! 👋\n\nLooking for your first home? Apartments in the New Administrative Capital from 1.6M EGP — with only 10% down and an 8-year payment plan.\n\nIncludes smart home tech and a coworking lounge.\n\nInterested? I can send you the full payment plan breakdown! 🏠" },
      { persona: 'Investor Collective', total_budget: 918500, est_leads: 298, channels: ['LinkedIn','Facebook','Email'], messaging: { emotional: 'Make your portfolio work while you sleep', rational: '8–12% rental yield, managed property', lifestyle: 'Beachfront, fully furnished, rental pool' }, facebook_ad: "Your next best investment isn't in the stock market. 📈\n\nCoastal units in the North Coast delivering 8–12% annual rental yield — fully furnished, fully managed.\n\n✓ Starting from 3.2M EGP\n✓ 8–12% projected annual yield\n✓ Full property management included\n\nDownload the investment brief →", instagram_caption: "Your money deserves better returns. 💰\n\nNorth Coast investment units:\n→ 8–12% annual rental yield\n→ Fully managed\n→ From 3.2M EGP\n\nDM \"ROI\" for the full breakdown.\n\n#InvestEgypt #NorthCoast #RealEstateInvestment", video_script: "SCENE 1 [0:00–0:10]: Aerial beachfront property at sunrise. VO: \"While you sleep, your property works.\"\nSCENE 2 [0:10–0:30]: Furnished unit tour, rental management dashboard.\nSCENE 4 [0:50–1:00]: CTA. TEXT: \"Download Investment Brief · North Coast\"", email_subject: 'Investment Brief: North Coast Units — 8–12% Projected Annual Yield', whatsapp_message: "Good morning,\n\nI wanted to share our latest investment brief — North Coast units projecting 8–12% annual rental yield with full property management included.\n\nFully furnished beachfront-adjacent units from 3.2M EGP.\n\nShall I send the full ROI breakdown? 📊" },
    ],
  },
  content: {
    total_assets: 40, total_personas: 4,
    phases_covered: ['Awareness', 'Consideration', 'Decision'],
    content_library: [
      {
        persona: 'Ahmed Al-Mansouri',
        targeting: {
          facebook: { age_range: '38–60', lookalike_source: 'Luxury unit buyers (past 24 months)', interests: ['Luxury real estate','Interior design','Golf','Fine dining','Business travel','Private aviation'], custom_audiences: ['C-suite LinkedIn engagers','High-net-worth retargeting','Past luxury inquiry list'] },
          google:   { match_types: 'Exact + Phrase', keywords: ['luxury apartments New Cairo','buy penthouse Cairo','premium real estate Egypt','invest luxury property Cairo'], negative_kws: ['rent','cheap','affordable','studio'] },
          linkedin: { job_titles: ['CEO','Managing Director','VP','Director','Partner'], seniority: ['Director','VP','C-Level','Partner','Owner'], industries: ['Banking & Finance','Oil & Gas','Consulting','Real Estate','Technology'] },
        },
        phase_copy: [
          { phase: 'Awareness',     headline: 'Some Addresses Are Earned',                  body: 'Introducing a rare collection of luxury residences in New Cairo — where panoramic city views meet curated finishes crafted for those who set the standard. Starting at 6.2M EGP.',                                                                                cta: 'Explore the Collection' },
          { phase: 'Consideration', headline: 'Your Peer Group Already Knows About This',   body: 'Schedule a private viewing of our luxury penthouse collection. Fewer than 12 units remain. Exclusive access for qualified buyers.',                                                                                                                               cta: 'Book Private Tour' },
          { phase: 'Decision',      headline: '72 Hours Remaining — Last 3 Luxury Units',   body: 'The penthouse collection is 91% reserved. Three units remain at the current launch price. After this weekend, the next phase pricing applies.',                                                                                                                  cta: 'Reserve Now — Final Price' },
        ],
        video_script: {
          title: 'LUXURY COLLECTION — BRAND FILM', duration: '60 seconds',
          scenes: [
            { id: 1, duration: '0:00–0:10', scene: 'Golden-hour drone over Cairo skyline', vo: "There are places you visit. Then there's the place you come home to.", text_on_screen: 'MARKESTATE LUXURY COLLECTION' },
            { id: 2, duration: '0:10–0:25', scene: 'Interior — marble lobby, infinity pool, penthouse living room', vo: "Crafted for those who don't settle.", text_on_screen: 'Residences from 6.2M EGP' },
            { id: 3, duration: '0:25–0:45', scene: 'Resident lifestyle — morning coffee on terrace, rooftop dinner', vo: "This is what you've earned. Welcome home.", text_on_screen: 'Private Tours · Limited Units' },
            { id: 4, duration: '0:45–1:00', scene: 'Logo lockup, contact details', vo: 'Schedule your private viewing today.', text_on_screen: 'Book Now — www.markestate.com' },
          ],
        },
        whatsapp_sequence: [
          { message_number: 1, type: 'Introduction',   timing: 'Day 1 – 7 PM', text: "Good evening,\n\nYou've been selected for an exclusive preview of our luxury collection in New Cairo — residences starting at 6.2M EGP with private concierge and rooftop infinity pool.\n\nOnly 12 units remain. Reply \"TOUR\" to reserve your slot. 🗝️" },
          { message_number: 2, type: 'Follow-up',      timing: 'Day 3 – 6 PM', text: "Hi,\n\nJust following up on our luxury collection. Two other buyers viewed the penthouse units this week — wanted to make sure you didn't miss your private slot.\n\nShall I reserve Thursday evening for you?" },
          { message_number: 3, type: 'Urgency Close',  timing: 'Day 7 – 5 PM', text: "⚡ Final notice: 3 luxury units remain at current pricing.\n\nAfter this weekend, next phase pricing applies (+12%). Last opportunity to secure launch pricing.\n\nReply now and I'll hold a unit for 48 hours. 🏛️" },
        ],
        instagram_variants: [
          { variant: 'Prestige Focus',    caption: "The city doesn't impress you. It performs for you. 🏙️\n\nA rare collection of luxury residences in New Cairo — designed for those who demand excellence.\n\n→ 6.2M EGP entry\n→ Sea & city views\n→ Limited units. Private viewings only.\n\nDrop \"TOUR\" in DMs. 🗝️\n\n#LuxuryLiving #NewCairo #RealEstate" },
          { variant: 'Investment Angle', caption: "🏛️ An address that works for you 24/7.\n\nProperty values in this New Cairo corridor have appreciated 18% YoY. Our luxury collection offers entry at 10% below market — while they last.\n\nSwipe to see the collection →\n\n#LuxuryInvestment #NewCairoProperty #CapitalGrowth" },
          { variant: 'Lifestyle Focus',  caption: "Morning swim. Rooftop dinner. City views from your living room. 🌅\n\nThis is what your next chapter looks like.\n\nLuxury residences in New Cairo from 6.2M EGP. Schedule a private tour — link in bio.\n\n#LuxuryLifestyle #PenthouseLife #NewCairo" },
        ],
      },
      {
        persona: 'Hana & Tarek Fouad',
        targeting: {
          facebook: { age_range: '28–45', lookalike_source: 'Family compound buyers (past 36 months)', interests: ['Family activities','Children education','Home improvement','Parenting','Schools in Egypt','Safe neighborhoods'], custom_audiences: ['Parents of school-age children','Sheikh Zayed area residents','Family compound inquiries'] },
          google:   { match_types: 'Broad Match Modified + Exact', keywords: ['family apartments Sheikh Zayed','buy apartment compound Cairo','school near compound Egypt','3 bedroom apartment 6 October'], negative_kws: ['studio','single','luxury penthouse','investment'] },
        },
        phase_copy: [
          { phase: 'Awareness',     headline: 'Where Your Family Grows',                    body: 'A gated community with on-site school, community pool, and 24/7 security in Sheikh Zayed. 3-bedroom apartments starting at 2.8M EGP with 10% down.',                                                                                                           cta: 'See the Community' },
          { phase: 'Consideration', headline: 'The School is Ready. The Pool is Open.',      body: 'Visit our compound this weekend — see why 340 families have already chosen their new home here. Weekend tours 10 AM – 6 PM.',                                                                                                                                  cta: 'Book Family Tour' },
          { phase: 'Decision',      headline: '14 Family Units Left — This Weekend Only',    body: "Our limited family collection is 87% reserved. Book before Sunday and lock in your price before Phase 2 pricing begins next month.",                                                                                                                            cta: 'Reserve My Unit' },
        ],
        video_script: {
          title: 'FAMILY COMPOUND — COMMUNITY FILM', duration: '60 seconds',
          scenes: [
            { id: 1, duration: '0:00–0:12', scene: 'Wide shot of compound entrance, children cycling, families in park', vo: 'Every parent wants the same thing for their family.', text_on_screen: 'MARKESTATE FAMILY RESIDENCES' },
            { id: 2, duration: '0:12–0:28', scene: 'School walkthrough, pool area, playground', vo: "Safety. Space. Community. And a school that's 5 minutes from your door.", text_on_screen: '3-Bed Units from 2.8M EGP' },
            { id: 3, duration: '0:28–0:50', scene: 'Family unpacking, kids decorating rooms, parents on terrace', vo: "This isn't just a home. This is where they'll grow up.", text_on_screen: '10% Down · 8-Year Plan · Ready 2026' },
            { id: 4, duration: '0:50–1:00', scene: 'CTA with compound aerial', vo: 'Book your family tour this weekend.', text_on_screen: 'Limited Units — Book Now' },
          ],
        },
        whatsapp_sequence: [
          { message_number: 1, type: 'Introduction',          timing: 'Day 1 – 4 PM', text: "Hi! 👋\n\nWe have a special offer for families this month: 3-bedroom apartments in our Sheikh Zayed compound starting at 2.8M EGP with only 10% down.\n\nOn-site school, pool, and 24/7 security. Delivery by 2026.\n\nWould you like to schedule a weekend family tour? 🏡" },
          { message_number: 2, type: 'Value Reinforcement',   timing: 'Day 4 – 6 PM', text: "Hello again!\n\nOver 340 families already chose our compound this year. Weekend tours are busy — slots this Saturday at 11 AM and 3 PM.\n\nShall I reserve one for you? 😊" },
          { message_number: 3, type: 'Final Offer',           timing: 'Day 8 – 5 PM', text: "🏡 14 family units remaining!\n\nPhase 2 pricing starts next month. Current price of 2.8M EGP only available until end of month.\n\nI can arrange a private tour at any time — let me know! 📅" },
        ],
        instagram_variants: [
          { variant: 'Community Feel',   caption: "Home is where your kids feel safe, your garden is green, and the neighbors know your name. 🏡\n\n3-bed units from 2.8M EGP · On-site school · Community pool\n\nTap the link to see available units. 👨‍👩‍👧‍👦\n\n#FamilyHome #SheikhZayed #CompoundLiving" },
          { variant: 'Practical Focus',  caption: "✅ 3-bedroom apartment\n✅ On-site school\n✅ 24/7 security\n✅ Community pool & playground\n✅ 10% down, 8-year installment\n✅ Ready 2026\n\nFrom 2.8M EGP in Sheikh Zayed.\n\n#RealEstate #FamilyFirst #SheikhZayed" },
          { variant: 'Emotional',        caption: "The moment they see their new room. 🥹\n\nThe backyard where they'll learn to ride their bike. The school 5 minutes away.\n\nGive your family this. From 2.8M EGP in Sheikh Zayed.\n\n#FamilyMemories #NewHome #CompoundLife" },
        ],
      },
      {
        persona: 'Nour El-Din Khalil',
        targeting: {
          facebook: { age_range: '24–36', lookalike_source: 'First-time buyers (past 18 months)', interests: ['Smart home technology','Modern architecture','Coworking spaces','Tech startups','Young professionals Egypt'], custom_audiences: ['New Capital area interest','First-time buyer intent','Young professional retargeting'] },
          google:   { match_types: 'Broad + Exact', keywords: ['first home Egypt','buy apartment New Capital','smart apartment Cairo','affordable apartment installment'], negative_kws: ['luxury','villa','commercial','investment only'] },
          linkedin: { job_titles: ['Software Engineer','Marketing Manager','Financial Analyst','Consultant','Product Manager'], seniority: ['Mid-Level','Senior','Manager'], industries: ['Technology','Finance','Marketing','Consulting'] },
        },
        phase_copy: [
          { phase: 'Awareness',     headline: 'Your First Home. Smarter Than You Think.', body: 'Modern apartments in the New Administrative Capital from 1.6M EGP — with smart home technology, coworking lounge, and only 10% down to start.',                                                                                                                  cta: 'Explore Floor Plans' },
          { phase: 'Consideration', headline: 'See Why 200+ Young Professionals Chose This', body: 'Schedule a tour and experience the smart home features, rooftop garden, and coworking spaces that make this the most talked-about new development.',                                                                                                            cta: 'Book Your Tour' },
          { phase: 'Decision',      headline: 'Last Units at Launch Price — This Week Only', body: 'Only 18 units remain at the current price. After this week, Phase 2 pricing begins. Lock in your launch rate today with just a 10% deposit.',                                                                                                                  cta: 'Reserve at Launch Price' },
        ],
        video_script: {
          title: 'YOUNG PROFESSIONAL — FIRST HOME FILM', duration: '60 seconds',
          scenes: [
            { id: 1, duration: '0:00–0:08', scene: 'Young professional arriving at sleek building entrance', vo: "Your first home says everything about where you're headed.", text_on_screen: 'MARKESTATE · NEW CAPITAL' },
            { id: 2, duration: '0:08–0:25', scene: 'Smart home features — lighting control, security app, climate system', vo: 'Smart. Modern. Completely yours.', text_on_screen: 'From 1.6M EGP · Smart Home Included' },
            { id: 3, duration: '0:25–0:50', scene: 'Coworking lounge, rooftop garden, fitness center', vo: '10% down. 8 years. Move in 2026.', text_on_screen: '10% Down · 8-Year Plan' },
            { id: 4, duration: '0:50–1:00', scene: 'CTA overlay on building exterior', vo: 'Your first step starts here.', text_on_screen: 'Book a Tour Today' },
          ],
        },
        whatsapp_sequence: [
          { message_number: 1, type: 'Introduction',       timing: 'Day 1 – 8 PM', text: "Hey! 👋\n\nLooking for your first home? Apartments in the New Administrative Capital from 1.6M EGP — only 10% down and an 8-year payment plan. Includes smart home tech and a coworking lounge.\n\nInterested? I can send you floor plans! 🏠" },
          { message_number: 2, type: 'Feature Highlight',  timing: 'Day 3 – 7 PM', text: "Hi again!\n\nOur New Capital apartments include built-in smart home systems (lighting, security, climate) — no extra cost. Plus rooftop garden and coworking lounge.\n\nWant to schedule a tour this weekend? 🏙️" },
          { message_number: 3, type: 'Urgency Close',      timing: 'Day 6 – 6 PM', text: "⏰ Only 18 units left at this price!\n\nPhase 2 pricing starts next week (+15%). Lock in your launch rate this week.\n\nI can hold a unit for 48 hours with just a 5K EGP deposit. Want me to do that? 🔑" },
        ],
        instagram_variants: [
          { variant: 'Lifestyle Appeal', caption: "2026 is your year. Make it count. ✨\n\nFirst home in the New Administrative Capital:\n→ From 1.6M EGP\n→ 10% down\n→ Smart home included\n\nSwipe for a tour → Link in bio.\n\n#FirstHome #NAC #SmartLiving" },
          { variant: 'Feature Focus',    caption: "Smart home. Rooftop garden. Coworking lounge. 🏠✨\n\nYour first apartment should come with all of this — and ours does.\n\nNew Capital apartments from 1.6M EGP · 10% down · 8-year plan.\n\n#SmartApartment #FirstHome #YoungProfessional" },
          { variant: 'FOMO Angle',       caption: "200+ young professionals already secured theirs. 🏃\n\nThe New Capital's most talked-about development is 82% reserved. Don't be the one who waited too long.\n\nFrom 1.6M EGP · Only 18 units left.\n\n#NewCapital #RealEstate #ActFast" },
        ],
      },
      {
        persona: 'Investor Collective',
        targeting: {
          facebook: { age_range: '38–65', lookalike_source: 'Investment property buyers (past 24 months)', interests: ['Real estate investment','Stock market','Passive income','Property management','Rental income'], custom_audiences: ['Investment property inquiries','High-net-worth retargeting','Previous buyer list'] },
          google:   { match_types: 'Exact + Phrase', keywords: ['investment property Egypt','buy rental unit North Coast','real estate ROI Egypt','coastal investment property'], negative_kws: ['residential only','rent seeking'] },
          linkedin: { job_titles: ['CEO','CFO','Investment Manager','Portfolio Manager'], seniority: ['Director','VP','C-Level','Owner'], industries: ['Financial Services','Real Estate','Investment Management','Private Equity'] },
        },
        phase_copy: [
          { phase: 'Awareness',     headline: 'Capital That Works While You Sleep',     body: 'North Coast investment units delivering 8–12% annual rental yield — fully furnished, professionally managed, ready to generate income from day one.',                                                                                                              cta: 'Download Investment Brief' },
          { phase: 'Consideration', headline: 'See the Full ROI Breakdown',             body: 'Our investment calculator shows exactly how your unit performs over 5 and 10 years — based on actual rental data from comparable North Coast properties.',                                                                                                         cta: 'Run My ROI Calculation' },
          { phase: 'Decision',      headline: 'Last 8 Investor Units at Current Price', body: 'Phase 2 pricing begins next month — 12% above current entry. Lock in your investment now and protect your yield from the first day.',                                                                                                                              cta: 'Secure My Investment' },
        ],
        video_script: {
          title: 'INVESTOR COLLECTION — ROI FILM', duration: '60 seconds',
          scenes: [
            { id: 1, duration: '0:00–0:10', scene: 'Aerial beachfront property at sunrise with rental occupancy data overlay', vo: 'While you sleep, your property works.', text_on_screen: 'MARKESTATE INVESTOR COLLECTION' },
            { id: 2, duration: '0:10–0:30', scene: 'Furnished unit tour, then property management dashboard showing occupancy', vo: 'Fully furnished. Fully managed. 8 to 12% annual rental yield.', text_on_screen: '8–12% Annual Rental Yield' },
            { id: 3, duration: '0:30–0:50', scene: 'ROI projection chart animating on screen', vo: 'Smarter than savings. More reliable than stocks.', text_on_screen: 'From 3.2M EGP · Managed Property' },
            { id: 4, duration: '0:50–1:00', scene: 'CTA with beachfront backdrop', vo: 'Download our investment brief today.', text_on_screen: 'Download Investment Brief' },
          ],
        },
        whatsapp_sequence: [
          { message_number: 1, type: 'Investment Brief',  timing: 'Day 1 – 10 AM', text: "Good morning,\n\nLatest investment brief for North Coast units — projecting 8–12% annual rental yield with full property management included.\n\nFully furnished beachfront-adjacent units from 3.2M EGP.\n\nShall I send the full ROI breakdown? 📊" },
          { message_number: 2, type: 'Data Follow-up',   timing: 'Day 3 – 11 AM', text: "Hi,\n\nSome useful data:\n• Average North Coast occupancy: 68% (peak: 94%)\n• Average nightly rate: 2,800–4,200 EGP\n• Net annual yield (after fees): 8.4–11.7%\n\nBased on actual rental data from comparable properties. Want the full 5-year projection? 📈" },
          { message_number: 3, type: 'Urgency Close',    timing: 'Day 7 – 9 AM', text: "Good morning,\n\nOnly 8 investor units remain at current pricing. Phase 2 launches next month at 12% above today's rate.\n\nIf you'd like to lock in current pricing, I need to know by end of this week.\n\nWant me to prepare a formal investment proposal? 🤝" },
        ],
        instagram_variants: [
          { variant: 'ROI Focus',           caption: "Your money deserves better returns. 💰\n\nNorth Coast investment units:\n→ 8–12% annual rental yield\n→ Fully managed\n→ From 3.2M EGP\n\nDM \"ROI\" for the full breakdown.\n\n#InvestEgypt #NorthCoast #RealEstateInvestment" },
          { variant: 'Passive Income',      caption: "Imagine receiving a rent transfer every month — without managing a single thing. 🏖️\n\nOur fully managed North Coast units do exactly that.\n\n8–12% annual yield · From 3.2M EGP\n\n#PassiveIncome #PropertyInvestment #NorthCoast" },
          { variant: 'Comparison Play',     caption: "Savings account: 12% p.a.\nStocks: Volatile\nOur North Coast units: 8–12% net yield + appreciation 📊\n\nThe math checks out.\n\nInvestor units from 3.2M EGP — fully managed, beachfront-adjacent.\n\n#InvestSmart #RealEstate" },
        ],
      },
    ],
  },
  analytics: {
    key_metrics: {
      projected_roi: '165%',
      projected_reservations: 189,
      cost_per_lead: 3299,
      cost_per_reservation: 27910,
      payback_period: '4.5 months',
    },
    baseline_scenario:  { leads: 439,  site_visits: 176, reservations: 30,  sales: 22,  cpl: 12012, conversion_rate: '6.8%',  projected_revenue: 2200000,  roi_pct: -58 },
    optimized_scenario: { leads: 1599, site_visits: 640, reservations: 189, sales: 140, cpl: 3299,  conversion_rate: '11.8%', projected_revenue: 14000000, roi_pct: 165 },
    uplift: { leads: '+264% more leads', site_visits: '+264% more site visits', reservations: '+530% more reservations' },
    revenue_forecast: {
      basis: '2.5% commission on projected sales at avg unit price 4M EGP',
      conservative:  9800000,
      base:         14000000,
      optimistic:   19600000,
    },
    weekly_metrics: [],
    per_persona_metrics: [
      { persona: 'Ahmed Al-Mansouri',  budget: 2437500, est_leads: 366, est_visits: 146, est_reservations: 48,  cpl: 6661 },
      { persona: 'Hana & Tarek Fouad', budget: 1318000, est_leads: 527, est_visits: 264, est_reservations: 69,  cpl: 2501 },
      { persona: 'Nour El-Din Khalil', budget: 601000,  est_leads: 408, est_visits: 163, est_reservations: 33,  cpl: 1473 },
      { persona: 'Investor Collective', budget: 918500,  est_leads: 298, est_visits: 119, est_reservations: 39,  cpl: 3082 },
    ],
  },
}
