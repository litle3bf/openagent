// Mock data + simulated command flows for the OpenAgent prototype.
// Used by /chat, /demo, /history, /templates so everything feels real.

export type MsgRole = "user" | "claude" | "system";

export type ChatStep =
  | { kind: "thinking"; text: string; ms: number }
  | { kind: "action"; title: string; subtitle?: string; ms: number }
  | { kind: "screenshot"; title: string; url: string; ms: number }
  | { kind: "table"; title: string; columns: string[]; rows: (string | number)[][]; ms: number }
  | { kind: "text"; text: string; ms: number; followUps?: string[] };

export interface CommandFlow {
  matchers: string[]; // lowercase keywords that trigger this flow
  title: string;
  steps: ChatStep[];
}

// Mock screenshots: simple data URIs so no network needed.
const shot = (label: string, color = "#1e293b") =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'>
      <rect width='800' height='500' fill='${color}'/>
      <rect x='0' y='0' width='800' height='40' fill='#0f172a'/>
      <circle cx='20' cy='20' r='6' fill='#ef4444'/>
      <circle cx='40' cy='20' r='6' fill='#eab308'/>
      <circle cx='60' cy='20' r='6' fill='#22c55e'/>
      <rect x='100' y='10' width='600' height='20' rx='6' fill='#1e293b'/>
      <text x='110' y='25' font-family='monospace' font-size='12' fill='#94a3b8'>${label}</text>
      <rect x='40' y='80' width='720' height='80' rx='8' fill='#0f172a'/>
      <rect x='40' y='180' width='340' height='280' rx='8' fill='#0f172a'/>
      <rect x='400' y='180' width='360' height='130' rx='8' fill='#0f172a'/>
      <rect x='400' y='330' width='360' height='130' rx='8' fill='#0f172a'/>
      <text x='60' y='120' font-family='Inter,sans-serif' font-size='18' fill='#60a5fa' font-weight='700'>${label}</text>
    </svg>`,
  )}`;

export const MOCK_SCREENSHOTS = {
  pagouLogin: shot("pagou.ai · login"),
  pagouDash: shot("pagou.ai · dashboard"),
  googleAds: shot("ads.google.com · campaigns"),
  shopify: shot("shopify · orders"),
  facebook: shot("facebook · ads manager"),
  linkedin: shot("linkedin · search"),
  amazon: shot("amazon.com · product page"),
  notion: shot("notion · workspace"),
  gmail: shot("gmail · inbox"),
  twitter: shot("x.com · home"),
  airbnb: shot("airbnb · flights"),
  generic: shot("loading…"),
};

export const COMMAND_FLOWS: CommandFlow[] = [
  {
    matchers: ["order", "pagou", "sale", "revenue"],
    title: "Pagou.ai daily orders",
    steps: [
      { kind: "thinking", text: "Planning: open Pagou, sign in, scrape today's orders, summarize.", ms: 900 },
      { kind: "action", title: "Opening browser", subtitle: "Chromium 120 · residential proxy (BR)", ms: 1200 },
      { kind: "action", title: "Navigating to pagou.ai", ms: 1100 },
      { kind: "screenshot", title: "Login page loaded", url: MOCK_SCREENSHOTS.pagouLogin, ms: 800 },
      { kind: "action", title: "Logging in with saved credentials", ms: 1500 },
      { kind: "screenshot", title: "Dashboard loaded", url: MOCK_SCREENSHOTS.pagouDash, ms: 700 },
      { kind: "action", title: "Filtering: today only", ms: 900 },
      {
        kind: "table",
        title: "Orders today",
        columns: ["Time", "Customer", "Items", "Total"],
        rows: [
          ["09:14", "M. Andrade", 2, "$74.00"],
          ["10:02", "L. Costa", 1, "$29.00"],
          ["10:47", "J. Silva", 4, "$182.00"],
          ["11:35", "A. Pereira", 1, "$48.00"],
          ["12:18", "R. Souza", 3, "$129.00"],
          ["13:01", "F. Lima", 2, "$96.00"],
        ],
        ms: 700,
      },
      {
        kind: "text",
        text: "**23 orders today, totaling $1,847.** Average ticket $80.30 — up 12% vs yesterday. Top product: *Phone Case Pro* (8 units).",
        ms: 600,
        followUps: ["Export to CSV", "Compare to last week", "Email this report"],
      },
    ],
  },
  {
    matchers: ["ads", "spend", "google ads", "campaign"],
    title: "Google Ads spend check",
    steps: [
      { kind: "thinking", text: "Opening Google Ads, pulling yesterday's spend per campaign.", ms: 800 },
      { kind: "action", title: "Opening ads.google.com", ms: 1200 },
      { kind: "screenshot", title: "Ads manager", url: MOCK_SCREENSHOTS.googleAds, ms: 700 },
      { kind: "action", title: "Selecting account · Brand · 2025", ms: 900 },
      {
        kind: "table",
        title: "Spend yesterday",
        columns: ["Campaign", "Spend", "Conv.", "CPA"],
        rows: [
          ["BR · Brand", "$184.10", 12, "$15.34"],
          ["BR · Search", "$412.80", 27, "$15.29"],
          ["BR · Performance Max", "$298.50", 19, "$15.71"],
          ["US · Retargeting", "$92.40", 6, "$15.40"],
        ],
        ms: 700,
      },
      {
        kind: "text",
        text: "**Total spend yesterday: $987.80** across 4 campaigns. CPA stable at ~$15.4. Performance Max is delivering the most conversions but at slightly higher CPA.",
        ms: 500,
        followUps: ["Pause underperformers", "Increase Search budget +20%", "Send to Slack"],
      },
    ],
  },
  {
    matchers: ["lead", "linkedin", "prospect", "find people"],
    title: "LinkedIn lead enrichment",
    steps: [
      { kind: "thinking", text: "Opening LinkedIn, searching for HR managers in Berlin.", ms: 900 },
      { kind: "action", title: "Opening linkedin.com", ms: 1200 },
      { kind: "action", title: "Searching: HR Manager · Berlin · 200+ employees", ms: 1300 },
      { kind: "screenshot", title: "Search results", url: MOCK_SCREENSHOTS.linkedin, ms: 700 },
      { kind: "action", title: "Captcha encountered → solving (2Captcha)", ms: 1800 },
      { kind: "action", title: "Extracting profiles 1–25", ms: 1500 },
      {
        kind: "table",
        title: "Top 6 leads",
        columns: ["Name", "Title", "Company", "Email guess"],
        rows: [
          ["Anna Becker", "Head of HR", "Trivago", "anna.becker@trivago.com"],
          ["Jonas Klein", "HR Manager", "Zalando", "jonas.klein@zalando.de"],
          ["Mira Lange", "Talent Lead", "N26", "mira.l@n26.com"],
          ["Felix Bauer", "People Ops", "Delivery Hero", "felix.bauer@deliveryhero.com"],
          ["Sofia Wagner", "VP People", "GetYourGuide", "sofia.w@getyourguide.com"],
          ["Lukas Müller", "HRBP", "HelloFresh", "lukas.m@hellofresh.de"],
        ],
        ms: 700,
      },
      {
        kind: "text",
        text: "Found **25 verified leads** with email guesses (confidence ≥ 0.78). Want me to push them to your CRM?",
        ms: 500,
        followUps: ["Push to HubSpot", "Download as CSV", "Run Hunter.io verification"],
      },
    ],
  },
  {
    matchers: ["price", "competitor", "monitor", "compare"],
    title: "Competitor price monitor",
    steps: [
      { kind: "thinking", text: "Visiting 4 competitor URLs and extracting current prices.", ms: 800 },
      { kind: "action", title: "Visiting competitorA.com/pricing", ms: 1200 },
      { kind: "screenshot", title: "competitorA pricing", url: MOCK_SCREENSHOTS.amazon, ms: 600 },
      { kind: "action", title: "Visiting 3 more sites", ms: 2200 },
      {
        kind: "table",
        title: "Price comparison",
        columns: ["Vendor", "Plan", "Price", "Change"],
        rows: [
          ["CompetitorA", "Pro", "$89", "↑ +$10"],
          ["CompetitorB", "Pro", "$99", "—"],
          ["CompetitorC", "Pro", "$79", "↓ -$5"],
          ["You", "Pro", "$129", "—"],
        ],
        ms: 600,
      },
      {
        kind: "text",
        text: "CompetitorA raised prices by $10 this week. CompetitorC ran a -$5 promo. You're priced **$30–50 above market** but with more features.",
        ms: 400,
        followUps: ["Set up daily alert", "Draft pricing memo"],
      },
    ],
  },
  {
    matchers: ["flight", "trip", "travel", "hotel"],
    title: "Flight search",
    steps: [
      { kind: "thinking", text: "Searching SFO → Tokyo, flexible dates ±3 days.", ms: 900 },
      { kind: "action", title: "Opening google.com/flights", ms: 1200 },
      { kind: "screenshot", title: "Flights results", url: MOCK_SCREENSHOTS.airbnb, ms: 700 },
      {
        kind: "table",
        title: "Cheapest options",
        columns: ["Date", "Airline", "Stops", "Price"],
        rows: [
          ["Mar 12", "ZIPAIR", "Direct", "$612"],
          ["Mar 13", "ANA", "Direct", "$684"],
          ["Mar 14", "United", "1 stop", "$598"],
          ["Mar 15", "JAL", "Direct", "$701"],
        ],
        ms: 600,
      },
      {
        kind: "text",
        text: "Cheapest is **United Mar 14 at $598** (1 stop in LAX, +3h). Best direct: **ZIPAIR Mar 12 at $612**.",
        ms: 400,
        followUps: ["Book ZIPAIR Mar 12", "Show return flights", "Track price"],
      },
    ],
  },
  {
    matchers: ["form", "fill", "csv", "bulk"],
    title: "Bulk form fill",
    steps: [
      { kind: "thinking", text: "Reading uploaded CSV (47 rows). Will fill the form for each row.", ms: 800 },
      { kind: "action", title: "Opening target form", ms: 1100 },
      { kind: "screenshot", title: "Empty form loaded", url: MOCK_SCREENSHOTS.notion, ms: 600 },
      { kind: "action", title: "Filling row 1 of 47…", ms: 1400 },
      { kind: "action", title: "Filling row 25 of 47…", ms: 1400 },
      { kind: "action", title: "Filling row 47 of 47…", ms: 1200 },
      {
        kind: "text",
        text: "**47/47 submissions successful** in 3m 12s. 0 errors. Confirmation IDs saved to `/tmp/submissions.csv`.",
        ms: 400,
        followUps: ["Download confirmations", "Run again with new file"],
      },
    ],
  },
];

export const DEFAULT_FLOW: CommandFlow = {
  matchers: [],
  title: "Generic task",
  steps: [
    { kind: "thinking", text: "Let me figure out the best way to do this.", ms: 900 },
    { kind: "action", title: "Opening browser", ms: 1100 },
    { kind: "action", title: "Working on it…", ms: 1600 },
    { kind: "screenshot", title: "Working", url: MOCK_SCREENSHOTS.generic, ms: 700 },
    {
      kind: "text",
      text: "Done. I've completed the task — happy to dive deeper or run a follow-up.",
      ms: 400,
      followUps: ["Show me the details", "Save as a template"],
    },
  ],
};

export function pickFlow(input: string): CommandFlow {
  const q = input.toLowerCase();
  return COMMAND_FLOWS.find((f) => f.matchers.some((m) => q.includes(m))) ?? DEFAULT_FLOW;
}

// Pre-built fake conversations shown in the chat sidebar.
export interface MockConversation {
  id: string;
  title: string;
  preview: string;
  updatedAt: string;
}

export const MOCK_CONVERSATIONS: MockConversation[] = [
  { id: "c1", title: "Pagou.ai daily report", preview: "23 orders today, totaling $1,847", updatedAt: "2h ago" },
  { id: "c2", title: "Google Ads spend check", preview: "Total spend yesterday: $987.80", updatedAt: "5h ago" },
  { id: "c3", title: "LinkedIn HR Berlin", preview: "Found 25 verified leads", updatedAt: "yesterday" },
  { id: "c4", title: "Competitor pricing memo", preview: "CompetitorA raised by $10", updatedAt: "2d ago" },
  { id: "c5", title: "Phone case suppliers", preview: "Top 8 suppliers from Alibaba", updatedAt: "3d ago" },
  { id: "c6", title: "Tokyo trip flights", preview: "Cheapest: ZIPAIR $612", updatedAt: "5d ago" },
  { id: "c7", title: "Pixel debug on Lovable", preview: "Fired the right event after fix", updatedAt: "1w ago" },
  { id: "c8", title: "Refund batch processed", preview: "12 refunds completed", updatedAt: "1w ago" },
];

export const TEMPLATE_LIBRARY = [
  { id: "t1", name: "Daily e-commerce report", description: "Aggregates sales across Shopify, Pagou, and Stripe.", category: "E-commerce", icon: "ShoppingCart", usageCount: 1243, prompt: "Generate today's e-commerce sales report" },
  { id: "t2", name: "Competitor price monitor", description: "Checks rival pricing pages and flags changes.", category: "Research", icon: "BarChart3", usageCount: 892, prompt: "Check competitor prices and tell me what changed" },
  { id: "t3", name: "Lead enrichment", description: "Takes a list and finds emails, titles, and socials.", category: "Sales", icon: "Users", usageCount: 2104, prompt: "Enrich this list of leads with emails and titles" },
  { id: "t4", name: "Content scheduler", description: "Posts the queue to X, LinkedIn, and Instagram.", category: "Social", icon: "Calendar", usageCount: 671, prompt: "Schedule today's content queue across socials" },
  { id: "t5", name: "Bulk form filler", description: "Fills any form from a CSV row by row.", category: "Ops", icon: "FileSpreadsheet", usageCount: 488, prompt: "Fill the form using the attached CSV" },
  { id: "t6", name: "Inbox triage", description: "Reads unread email and drafts replies for you.", category: "Productivity", icon: "Mail", usageCount: 1532, prompt: "Triage my inbox and draft replies for the urgent ones" },
];

export const HISTORY_TASKS = [
  { id: "h1", title: "Pagou.ai daily report", category: "E-commerce", status: "success" as const, durationMs: 38_000, screenshots: 4, when: "2h ago", summary: "23 orders, $1,847 in revenue." },
  { id: "h2", title: "Google Ads spend check", category: "Marketing", status: "success" as const, durationMs: 24_000, screenshots: 2, when: "5h ago", summary: "Spent $987.80 across 4 campaigns." },
  { id: "h3", title: "LinkedIn HR Berlin", category: "Sales", status: "success" as const, durationMs: 122_000, screenshots: 7, when: "yesterday", summary: "Found 25 verified leads." },
  { id: "h4", title: "Refund batch", category: "Ops", status: "success" as const, durationMs: 410_000, screenshots: 12, when: "yesterday", summary: "12 refunds completed." },
  { id: "h5", title: "Shopify inventory sync", category: "E-commerce", status: "failed" as const, durationMs: 12_000, screenshots: 1, when: "2d ago", summary: "Auth expired — needs your input." },
  { id: "h6", title: "Tokyo trip flights", category: "Personal", status: "success" as const, durationMs: 18_000, screenshots: 3, when: "5d ago", summary: "Cheapest direct: ZIPAIR $612." },
];

export const SUGGESTED_COMMANDS = [
  "Get my Pagou.ai orders today",
  "Check Google Ads spend",
  "Find HR leads in Berlin",
  "Compare competitor prices",
  "Find cheap flights to Tokyo",
  "Fill this form from a CSV",
];

export const DESKTOP_FRAMES = [
  MOCK_SCREENSHOTS.pagouDash,
  MOCK_SCREENSHOTS.googleAds,
  MOCK_SCREENSHOTS.linkedin,
  MOCK_SCREENSHOTS.shopify,
  MOCK_SCREENSHOTS.notion,
  MOCK_SCREENSHOTS.gmail,
];
