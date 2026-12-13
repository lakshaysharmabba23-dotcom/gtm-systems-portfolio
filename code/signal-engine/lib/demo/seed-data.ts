import type { Company, ICPConfig, JobRun, NormalizedSignal, ScoreResult, WhyNowResult } from "@/lib/types";
import { scoreCompany, type ScoringSignalInput } from "@/lib/scoring/engine";
import { generateWhyNowDemo } from "@/lib/ai/why-now";

/** Fictional companies + signals for demo/local dev. Clearly synthetic —
 * none of these are real businesses, and nothing here claims to be. This
 * is what the UI renders whenever Supabase isn't configured, and what
 * DEMO_MODE=true feeds into the ingestion sources instead of a live
 * fetch, so the same normalize -> resolve -> score -> why-now code runs
 * either way. */

export const DEMO_ICP: ICPConfig = {
  id: "demo-icp",
  name: "Demo ICP — B2B SaaS, 50-500 employees",
  target_industries: ["SaaS", "DevTools", "MarTech"],
  excluded_industries: ["Gambling", "Adult Content"],
  min_employees: 50,
  max_employees: 500,
  target_geographies: ["United States", "Canada", "United Kingdom"],
  min_funding_usd: 2_000_000,
  target_job_titles: ["VP Sales", "CRO", "Head of Growth"],
  required_technologies: ["Salesforce", "HubSpot"],
  weights: {
    industry: 20,
    employee: 15,
    geography: 10,
    funding: 10,
    technology: 10,
    signal_strength: 20,
    signal_recency: 15,
  },
  qualification_threshold: 60,
  updated_at: new Date().toISOString(),
};

export interface DemoCompanySeed {
  company: Omit<Company, "created_at" | "updated_at">;
  signals: Array<NormalizedSignal & { daysAgo: number }>;
}

const now = Date.now();
const isoDaysAgo = (days: number) => new Date(now - days * 24 * 60 * 60 * 1000).toISOString();

export const DEMO_COMPANIES: DemoCompanySeed[] = [
  {
    company: {
      id: "6d2c9676-c864-4776-adde-c2d13a3bf4bc",
      name: "Northwind Analytics",
      domain: "northwindanalytics.io",
      industry: "SaaS",
      employee_count: 180,
      country: "United States",
      region: "California",
      funding_stage: "Series B",
      total_funding_usd: 28_000_000,
      technologies: ["Salesforce", "HubSpot", "Segment"],
    },
    signals: [
      {
        company_name: "Northwind Analytics",
        domain: "northwindanalytics.io",
        signal_type: "funding",
        signal_title: "Northwind Analytics raises $28M Series B",
        signal_description: "Northwind Analytics announced a $28M Series B led by a growth fund to expand its GTM team.",
        source_url: "https://example-news.test/northwind-series-b",
        source_name: "Demo Wire",
        detected_at: isoDaysAgo(2),
        published_at: isoDaysAgo(3),
        raw_data: {},
        daysAgo: 3,
      },
      {
        company_name: "Northwind Analytics",
        domain: "northwindanalytics.io",
        signal_type: "hiring",
        signal_title: "Northwind Analytics is hiring 6 SDRs",
        signal_description: "Job postings show Northwind Analytics is building out a new outbound sales pod.",
        source_url: "https://example-jobs.test/northwind-sdr",
        source_name: "Demo Jobs Board",
        detected_at: isoDaysAgo(5),
        published_at: isoDaysAgo(6),
        raw_data: {},
        daysAgo: 6,
      },
      {
        company_name: "Northwind Analytics",
        domain: "northwindanalytics.io",
        signal_type: "product_launch",
        signal_title: "Northwind Analytics's pricing page changed (3 lines added, 1 removed since last scan)",
        signal_description: 'Added: "Enterprise plan"; "Custom data retention"; "Talk to sales". Removed: "Contact us for a quote".',
        source_url: "https://example-news.test/northwind-pricing#change-1a2b3c4d",
        source_name: "Page change monitor",
        detected_at: isoDaysAgo(1),
        published_at: isoDaysAgo(1),
        raw_data: {},
        daysAgo: 1,
      },
    ],
  },
  {
    company: {
      id: "3e423809-65cf-45c0-be5f-e8a2525042be",
      name: "Cascade DevTools",
      domain: "cascadedevtools.com",
      industry: "DevTools",
      employee_count: 95,
      country: "Canada",
      region: "Ontario",
      funding_stage: "Series A",
      total_funding_usd: 9_500_000,
      technologies: ["HubSpot"],
    },
    signals: [
      {
        company_name: "Cascade DevTools",
        domain: "cascadedevtools.com",
        signal_type: "product_launch",
        signal_title: "Cascade DevTools launches self-serve CI plans",
        signal_description: "Cascade DevTools announced a new self-serve tier, opening a bottoms-up motion alongside sales.",
        source_url: "https://example-news.test/cascade-launch",
        source_name: "Demo Wire",
        detected_at: isoDaysAgo(10),
        published_at: isoDaysAgo(12),
        raw_data: {},
        daysAgo: 12,
      },
    ],
  },
  {
    company: {
      id: "33108575-35b6-466e-ab55-8d339af5d13e",
      name: "Brightleaf HR",
      domain: "brightleafhr.com",
      industry: "HR Tech",
      employee_count: 60,
      country: "United Kingdom",
      region: null,
      funding_stage: "Seed",
      total_funding_usd: 3_000_000,
      technologies: [],
    },
    signals: [
      {
        company_name: "Brightleaf HR",
        domain: "brightleafhr.com",
        signal_type: "leadership_change",
        signal_title: "Brightleaf HR names new VP of Revenue",
        signal_description: "Brightleaf HR appointed a new VP of Revenue to lead its first formal outbound motion.",
        source_url: "https://example-news.test/brightleaf-vp",
        source_name: "Demo Wire",
        detected_at: isoDaysAgo(40),
        published_at: isoDaysAgo(42),
        raw_data: {},
        daysAgo: 42,
      },
    ],
  },
  {
    company: {
      id: "7d6c93f6-c33c-4895-91d3-9fcf870790e1",
      name: "Anchor Payments",
      domain: "anchorpayments.co",
      industry: "Fintech",
      employee_count: 340,
      country: "United States",
      region: "New York",
      funding_stage: "Series C",
      total_funding_usd: 80_000_000,
      technologies: ["Salesforce"],
    },
    signals: [
      {
        company_name: "Anchor Payments",
        domain: "anchorpayments.co",
        signal_type: "news_mention",
        signal_title: "Anchor Payments named to a fintech watchlist",
        signal_description: "A roundup piece mentioned Anchor Payments among fintechs to watch this year.",
        source_url: "https://example-news.test/anchor-watchlist",
        source_name: "Demo Wire",
        detected_at: isoDaysAgo(75),
        published_at: isoDaysAgo(80),
        raw_data: {},
        daysAgo: 80,
      },
    ],
  },
  {
    company: {
      id: "1c619c3b-4cbf-4ae2-ab6e-6e478d3aeddf",
      name: "Solstice Growth",
      domain: "solsticegrowth.io",
      industry: "MarTech",
      employee_count: 130,
      country: "United States",
      region: "Texas",
      funding_stage: "Series A",
      total_funding_usd: 14_000_000,
      technologies: ["Salesforce", "HubSpot", "Snowflake"],
    },
    signals: [
      {
        company_name: "Solstice Growth",
        domain: "solsticegrowth.io",
        signal_type: "expansion",
        signal_title: "Solstice Growth opens a new EMEA office",
        signal_description: "Solstice Growth announced a new London office as part of its EMEA expansion.",
        source_url: "https://example-news.test/solstice-emea",
        source_name: "Demo Wire",
        detected_at: isoDaysAgo(1),
        published_at: isoDaysAgo(1),
        raw_data: {},
        daysAgo: 1,
      },
      {
        company_name: "Solstice Growth",
        domain: "solsticegrowth.io",
        signal_type: "hiring",
        signal_title: "Solstice Growth is hiring across GTM",
        signal_description: "Multiple open GTM roles posted this week, including AE and RevOps positions.",
        source_url: "https://example-jobs.test/solstice-gtm",
        source_name: "Demo Jobs Board",
        detected_at: isoDaysAgo(4),
        published_at: isoDaysAgo(4),
        raw_data: {},
        daysAgo: 4,
      },
      {
        company_name: "Solstice Growth",
        domain: "solsticegrowth.io",
        signal_type: "expansion",
        signal_title: 'Solstice Growth stood up a new "emea" subdomain',
        signal_description: "A TLS certificate was recently issued for emea.solsticegrowth.io, which usually means new infrastructure or a new product surface going live — typically well before any public announcement.",
        source_url: "https://emea.solsticegrowth.io",
        source_name: "Certificate Transparency Log",
        detected_at: isoDaysAgo(2),
        published_at: isoDaysAgo(2),
        raw_data: {},
        daysAgo: 2,
      },
    ],
  },
  {
    company: {
      id: "92534081-3445-4c0f-9321-01203ad3638a",
      name: "Fathom Metrics",
      domain: "fathommetrics.dev",
      industry: "Retail",
      employee_count: 12,
      country: "Germany",
      region: null,
      funding_stage: "Bootstrapped",
      total_funding_usd: 0,
      technologies: [],
    },
    signals: [
      {
        company_name: "Fathom Metrics",
        domain: "fathommetrics.dev",
        signal_type: "other",
        signal_title: "Fathom Metrics mentioned in a community thread",
        signal_description: "A brief community mention with little detail.",
        source_url: "https://example-forum.test/fathom-thread",
        source_name: "Demo Forum",
        detected_at: isoDaysAgo(150),
        published_at: isoDaysAgo(150),
        raw_data: {},
        daysAgo: 150,
      },
    ],
  },
];

export interface DemoAccount {
  company: Company;
  signals: NormalizedSignal[];
  score: ScoreResult;
  whyNow: WhyNowResult | null;
}

let cachedDataset: DemoAccount[] | null = null;

/** Runs the real scoring engine and the real (free) demo AI provider over
 * the fixtures above — the dashboard is exercising the same code paths
 * as a live pipeline run, just with authored input. Cached after first
 * call since the output is deterministic. */
export async function buildDemoDataset(): Promise<DemoAccount[]> {
  if (cachedDataset) return cachedDataset;

  const results: DemoAccount[] = [];
  for (const seed of DEMO_COMPANIES) {
    const company: Company = {
      ...seed.company,
      created_at: isoDaysAgo(200),
      updated_at: new Date().toISOString(),
    };
    const scoringSignals: ScoringSignalInput[] = seed.signals.map((s) => ({
      signal_type: s.signal_type,
      detected_at: s.detected_at,
      published_at: s.published_at,
    }));
    const score = scoreCompany(company, scoringSignals, DEMO_ICP);

    let whyNow: WhyNowResult | null = null;
    if (score.qualified) {
      whyNow = await generateWhyNowDemo(
        company,
        score,
        seed.signals.map((s) => ({
          claim: s.signal_title,
          source_url: s.source_url,
          source_name: s.source_name,
        }))
      );
    }

    results.push({ company, signals: seed.signals, score, whyNow });
  }

  cachedDataset = results.sort((a, b) => b.score.total_score - a.score.total_score);
  return cachedDataset;
}

export function buildDemoJobRuns(): JobRun[] {
  return [
    {
      run_id: "427207fd-3d00-411f-9185-a4974b1adff2",
      job: "ingestion-pipeline",
      started_at: isoDaysAgo(1),
      finished_at: isoDaysAgo(1),
      status: "success",
      records_processed: 8,
      records_created: 6,
      records_skipped: 2,
      errors: [],
    },
    {
      run_id: "48128534-973a-4f52-8403-4cea81457308",
      job: "ingestion-pipeline",
      started_at: isoDaysAgo(2),
      finished_at: isoDaysAgo(2),
      status: "partial_failure",
      records_processed: 5,
      records_created: 3,
      records_skipped: 1,
      errors: [{ message: "RSS feed timeout: saastr.com", context: "rss" }],
    },
  ];
}
