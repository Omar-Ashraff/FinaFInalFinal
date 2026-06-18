export const agents = [
  {
    id: 1,
    name: "Orchestrator Agent",
    role: "Central Brain",
    icon: "◈",
    color: "var(--accent)",
    desc: "Routes tasks between all specialized agents in sequence. Ensures coherent output and an integrated final campaign delivered to the dashboard.",
    outputs: ["Integrated campaign strategy", "Agent task routing", "Full pipeline result"],
  },
  {
    id: 2,
    name: "Ingestion Agent",
    role: "Data Engineering",
    icon: "⬆",
    color: "var(--accent)",
    desc: "Parses and validates real estate CSV or Excel uploads. Cleans, normalizes, and feature-engineers the dataset ready for ML clustering.",
    outputs: ["Cleaned unit records", "Normalized feature matrix", "Mode detection (units vs CRM)"],
  },
  {
    id: 3,
    name: "Clustering Agent",
    role: "AI Unit Clustering",
    icon: "⬡",
    color: "var(--accent)",
    desc: "Applies unsupervised ML (K-Means + Davies-Bouldin scoring) to automatically group real estate units into meaningful buyer-ready market segments.",
    outputs: ["Unit cluster assignments", "Silhouette quality scores", "Segment feature profiles"],
  },
  {
    id: 4,
    name: "Persona Agent",
    role: "Buyer Profiling",
    icon: "◎",
    color: "var(--accent)",
    desc: "Uses Claude LLM to generate rich buyer personas for each cluster, including demographics, motivations, pain points, preferred channels, and budget ranges.",
    outputs: ["Persona cards per cluster", "Channel preferences", "Messaging angles"],
  },
  {
    id: 5,
    name: "Strategy Agent",
    role: "Market Research & Strategy",
    icon: "◆",
    color: "var(--accent)",
    desc: "Runs market intelligence per persona: demand trends, competitor benchmarking, and channel budgets, then generates full ad copy: Facebook, Instagram, video scripts, email, and WhatsApp.",
    outputs: ["Market research report", "Channel budget allocation", "5-format ad copy per persona"],
  },
  {
    id: 6,
    name: "Planning Agent",
    role: "Campaign Planning",
    icon: "▣",
    color: "var(--accent)",
    desc: "Builds a fully automated week-by-week campaign plan with phase objectives, action items, creative briefs, per-persona tactics, and an LLM-generated executive summary.",
    outputs: ["Executive campaign summary", "Weekly plan with action items", "Full ad library per persona"],
  },
  {
    id: 7,
    name: "Research Agent",
    role: "Market Intelligence",
    icon: "◉",
    color: "var(--accent)",
    desc: "RAG-powered agent that retrieves grounded market intelligence per persona: demand trends, competitor pricing, channel benchmarks, and location-specific data to sharpen every strategic recommendation.",
    outputs: ["Demand trend reports", "Competitor pricing benchmarks", "Channel ROI benchmarks"],
  },
  {
    id: 8,
    name: "Content Agent",
    role: "Creative Production",
    icon: "▦",
    color: "var(--accent)",
    desc: "Generates all creative assets per persona: phase-aware ad copy, 60-second video scripts with scene breakdowns, 3-message WhatsApp drip sequences, Instagram caption variants, and platform-specific targeting lists for Facebook, Google, LinkedIn, and TikTok.",
    outputs: ["Phase-aware ad copy per funnel stage", "60-sec video script with scene breakdown", "WhatsApp drip sequence + Instagram variants", "Facebook interests, Google keywords, LinkedIn filters"],
  },
  {
    id: 9,
    name: "Report Agent",
    role: "PDF Generation",
    icon: "▤",
    color: "var(--accent)",
    desc: "Consumes the complete output of all 8 upstream agents and compiles a professional branded PDF report. Includes cover page, executive summary, clustering tables, persona cards, strategy breakdown, campaign plan, content samples, and full analytics. Downloadable in one click.",
    outputs: ["Branded A4 PDF report", "7-section structured document", "Client-ready presentation artifact"],
  },
  {
    id: 10,
    name: "Analytics Agent",
    role: "Performance Metrics",
    icon: "◑",
    color: "var(--accent)",
    desc: "Projects revenue forecasts, ROI, conversion rates, and cost per acquisition. Compares Baseline vs AI-Optimized scenarios with sensitivity analysis to show the measurable value of the system.",
    outputs: ["Revenue forecast model", "ROI and CPA projections", "Baseline vs Optimized comparison"],
  },
];

export const pipeline = [
  {
    layer: "01",
    title: "Data Engineering & Ingestion",
    desc: "Real estate unit datasets are uploaded as CSV or Excel. The Ingestion Agent cleans, validates, and normalizes all records, handling missing values, feature engineering, and mode detection (unit listings vs CRM leads).",
    icon: "⬆",
    tech: ["Data Cleaning & Validation", "Feature Extraction", "Normalization", "Mode Detection"],
  },
  {
    layer: "02",
    title: "AI Unit Clustering",
    desc: "Unsupervised machine learning groups units by price, area, view type, location, and delivery date into buyer-ready segments. Cluster quality is validated using Silhouette Score and Davies-Bouldin Index.",
    icon: "⬡",
    tech: ["K-Means Clustering", "Silhouette Scoring", "Davies-Bouldin Index", "Auto K Selection"],
  },
  {
    layer: "03",
    title: "Persona Generation",
    desc: "Claude LLM reasons over each cluster's statistics to generate rich buyer personas, including demographics, motivations, pain points, preferred channels, and budget ranges. Rule-based fallback if API unavailable.",
    icon: "◎",
    tech: ["LLM Persona Generation", "Cluster Profiling", "Channel Matching", "Rule-Based Fallback"],
  },
  {
    layer: "04",
    title: "Strategy, Research, Planning and Analytics",
    desc: "The Strategy Agent generates 5-format ad copy per persona. The Research Agent benchmarks competitors and channels. The Planning Agent builds a full week-by-week plan with executive summary and creative briefs. The Analytics Agent projects ROI, revenue, and compares Baseline vs AI-Optimized scenarios.",
    icon: "▣",
    tech: ["Ad Copy Generation", "Competitor Benchmarking", "Weekly Campaign Planning", "ROI and Revenue Forecast"],
  },
];

export const navItems = ["Overview", "Pipeline", "Agents", "Run Pipeline", "Simulation", "Run History", "Tools", "Metrics"];

export const teamMembers = ["Mohamed El-Sayed", "Salma Tawfik", "Youssef Aboelezz", "Omar Ashraf"];

export const demoSteps = [
  { label: "Upload Dataset",   detail: "Loading real estate units from Cairo & North Coast...", icon: "⬆" },
  { label: "Ingestion Agent",  detail: "Cleaning, validating, normalizing unit features...", icon: "⬆" },
  { label: "Clustering Agent", detail: "Running K-Means, clusters detected with Silhouette scoring", icon: "⬡" },
  { label: "Persona Agent",    detail: "Claude matched: Luxury Buyers, Young Professionals, Investors, Families", icon: "◎" },
  { label: "Strategy Agent",   detail: "Market research done, ad copy generated for all personas", icon: "◆" },
  { label: "Research Agent",   detail: "Competitor analysis complete, channel benchmarks ready", icon: "◉" },
  { label: "Planning Agent",   detail: "Weekly plan built, executive summary written, ad library ready", icon: "▣" },
  { label: "Analytics Agent",  detail: "ROI projections done, revenue forecast complete", icon: "◑" },
];

export const demoResults = [
  { label: "Clusters Found",       val: "4",     color: "var(--accent)" },
  { label: "Personas Generated",   val: "4",     color: "var(--accent)" },
  { label: "Units Prioritized",    val: "1,200", color: "var(--accent)" },
  { label: "Campaign Weeks",       val: "8",     color: "var(--accent)" },
  { label: "Ad Formats Generated", val: "5",     color: "var(--accent)" },
  { label: "Est. Conversion Lift", val: "+34%",  color: "var(--accent)" },
];

export const risks = [
  { risk: "LLM Errors",        mit: "All Claude calls have rule-based fallbacks; the pipeline always completes even without an API key." },
  { risk: "Weak Clustering",   mit: "Multiple K values tested automatically; best K selected by Silhouette Score and Davies-Bouldin Index." },
  { risk: "API Cost Overruns", mit: "Calls are batched per cluster/persona only, keeping token usage proportional to cluster count." },
];
