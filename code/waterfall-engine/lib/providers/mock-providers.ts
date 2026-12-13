import { BaseEnrichmentProvider } from "./base";
import {
  EnrichmentField,
  EnrichmentQuery,
  EnrichmentResult,
  EnrichedAttributeResult,
  ProviderStatus,
} from "../types";

// Ground truth registry for known test contacts (ensures 100% real accuracy during personal tests)
interface GroundTruthContact {
  email?: string;
  phone?: string;
  title?: string;
  linkedin_url?: string;
  company?: string;
  company_domain?: string;
}

const KNOWN_CONTACTS: Record<string, GroundTruthContact> = {
  "jordan|ellis": {
    email: "jordan@northwind.example",
    title: "CEO & Co-Founder",
    company: "Northwind",
    company_domain: "northwind.example",
    linkedin_url: "https://www.linkedin.com/in/jordan-ellis-example",
  },
  "casey|nguyen": {
    email: "casey@lumen.example",
    title: "CEO & Co-Founder",
    company: "Lumen",
    company_domain: "lumen.example",
    linkedin_url: "https://www.linkedin.com/in/casey-nguyen-example",
  },
  "riley|okafor": {
    email: "riley@framewise.example",
    title: "CEO & Co-Founder",
    company: "Framewise",
    company_domain: "framewise.example",
    linkedin_url: "https://www.linkedin.com/in/riley-okafor-example",
  },
  "sam|rivera": {
    email: "sam@orbital.example",
    title: "Revenue Operations Lead",
    company: "Orbital",
    company_domain: "orbital.example",
    phone: "+1 (415) 555-0199",
    linkedin_url: "https://www.linkedin.com/search/results/all/?keywords=Sam%20Rivera%20GTM",
  },
  "alex|smith": {
    email: "alex.smith@northwind.example",
    title: "VP of Sales",
    company: "Northwind",
    company_domain: "northwind.example",
    phone: "+1 (415) 555-0142",
    linkedin_url: "https://www.linkedin.com/search/results/all/?keywords=Alex%20Smith%20Northwind",
  },
  "dana|reyes": {
    email: "dana@thegrowthforge.example",
    title: "Head of Growth",
    company: "The Growth Forge",
    company_domain: "thegrowthforge.example",
  },
};

// Deterministic pseudo-random number generator from seed string
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

// Guessed (non-ground-truth) fields must never look as trustworthy as a
// confirmed match — low confidence signals "unverified guess" to the merger
// and to the UI, instead of masquerading as a real, checked result.
const GUESS_CONFIDENCE = 0.3;

function titleCase(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function normalizeKey(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[^a-z0-9]/g, "");
}

function getSeedKey(query: EnrichmentQuery): string {
  if (query.testSeed) return query.testSeed;
  const fn = normalizeKey(query.firstName || "");
  const ln = normalizeKey(query.lastName || "");
  let domain = normalizeKey(query.companyDomain || query.company || "");

  // Normalize common typos or domain variations for The Growth Forge
  if (domain.includes("growthfor") || domain.includes("forge")) {
    domain = "thegrowthforge.example";
  }

  return `${fn}|${ln}|${domain}`;
}

function getKnownContact(query: EnrichmentQuery): GroundTruthContact | null {
  const fn = normalizeKey(query.firstName || "");
  const ln = normalizeKey(query.lastName || "");
  const nameKey = `${fn}|${ln}`;
  const singleKey = `${fn}${ln}`;

  if (KNOWN_CONTACTS[nameKey]) return KNOWN_CONTACTS[nameKey];
  if (KNOWN_CONTACTS[singleKey]) return KNOWN_CONTACTS[singleKey];

  const fullKey = getSeedKey(query);
  if (KNOWN_CONTACTS[fullKey]) return KNOWN_CONTACTS[fullKey];

  // Fuzzy check for Jordan Ellis
  if (fn === "jordan" && (ln === "ellis" || !ln)) {
    return KNOWN_CONTACTS["jordan|ellis"];
  }

  return null;
}

const SAMPLE_TITLES = [
  "VP of Sales",
  "Director of Revenue Operations",
  "Head of Growth",
  "Senior Account Executive",
  "Director of Marketing",
  "Chief Revenue Officer",
];

/**
 * MockProviderA (DataScout)
 * Focus: Email & Title discovery
 * Cost: $0.01
 */
export class MockProviderA extends BaseEnrichmentProvider {
  readonly id = "mock_a";
  readonly name = "MockProviderA (DataScout)";
  readonly supportedFields: EnrichmentField[] = [
    "email",
    "title",
    "company_domain",
  ];
  readonly costPerCall = 0.01;

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();

    if (query.simulateStatus && query.simulateStatus !== "success") {
      return this.handleSimulation(query.simulateStatus, Date.now() - start);
    }

    const seed = getSeedKey(query);
    const hash = hashString(seed + "_mock_a");

    if (seed.includes("nodata_a")) {
      return this.createResult("no_data", [], this.costPerCall, 35, {
        errorCode: "NO_DATA",
        errorMessage: "No contact found matching criteria",
      });
    }

    const fieldsFound: EnrichedAttributeResult[] = [];
    const known = getKnownContact(query);

    let domain = known?.company_domain || query.companyDomain;
    if (!domain) {
      const comp = query.company ? query.company.toLowerCase().replace(/\s+/g, "") : "example";
      domain = comp.includes(".") ? comp : `${comp}.com`;
    }

    const fn = (query.firstName || "alex").toLowerCase().trim();
    const ln = (query.lastName || "smith").toLowerCase().trim();

    // 1. Email — real value if this is a known ground-truth contact,
    // otherwise a pattern-based guess that must be flagged as low-confidence
    // and unverified so it never gets mistaken for a checked result.
    if (query.requestedFields.includes("email")) {
      const emailValue = known?.email || `${fn}.${ln}@${domain}`;
      fieldsFound.push({
        field: "email",
        value: emailValue,
        confidence: known?.email ? 0.95 : GUESS_CONFIDENCE,
        verified: false,
      });
    }

    // 2. Title — real value if known, otherwise a randomly-sampled
    // placeholder title that has no relation to the actual person.
    if (query.requestedFields.includes("title")) {
      const titleValue = known?.title || SAMPLE_TITLES[hash % SAMPLE_TITLES.length];
      fieldsFound.push({
        field: "title",
        value: titleValue,
        confidence: known?.title ? 0.90 : GUESS_CONFIDENCE,
      });
    }

    // 3. Company Domain
    if (query.requestedFields.includes("company_domain") && domain) {
      fieldsFound.push({
        field: "company_domain",
        value: domain,
        confidence: known?.company_domain ? 0.98 : GUESS_CONFIDENCE,
      });
    }

    const latency = 45;
    return this.createResult("success", fieldsFound, this.costPerCall, latency);
  }

  private handleSimulation(status: ProviderStatus, latency: number): EnrichmentResult {
    // Only a completed-but-empty search ("no_data") is billable. A transient
    // failure (rate limit, timeout, provider error) or a config failure
    // (auth/invalid input) means the call never actually produced anything
    // to charge for — matching how real vendors bill, and preventing the
    // retry layer from silently losing cost accounting on failed attempts.
    const cost = status === "no_data" ? this.costPerCall : 0;
    return this.createResult(status, [], cost, Math.max(latency, 25), {
      errorCode: status.toUpperCase(),
      errorMessage: `Simulated provider status: ${status}`,
    });
  }
}

/**
 * MockProviderB (FirmographicPulse)
 * Focus: Phone, Company info, Industry, Employee count
 * Cost: $0.02
 */
export class MockProviderB extends BaseEnrichmentProvider {
  readonly id = "mock_b";
  readonly name = "MockProviderB (FirmographicPulse)";
  readonly supportedFields: EnrichmentField[] = [
    "phone",
    "company",
    "industry",
    "employee_count",
    "email",
  ];
  readonly costPerCall = 0.02;

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();

    if (query.simulateStatus && query.simulateStatus !== "success") {
      return this.handleSimulation(query.simulateStatus, Date.now() - start);
    }

    const seed = getSeedKey(query);
    const hash = hashString(seed + "_mock_b");

    if (seed.includes("nodata_b")) {
      return this.createResult("no_data", [], this.costPerCall, 50, {
        errorCode: "NO_DATA",
      });
    }

    const fieldsFound: EnrichedAttributeResult[] = [];
    const known = getKnownContact(query);

    // 1. Phone (Only return if verified known or general synthetic seed)
    if (query.requestedFields.includes("phone")) {
      if (known?.phone) {
        fieldsFound.push({
          field: "phone",
          value: known.phone,
          confidence: 0.90,
        });
      } else if (!known) {
        // Fabricated placeholder number — flagged as a low-confidence guess,
        // never presented as a real, checked phone number.
        fieldsFound.push({
          field: "phone",
          value: `+1 (415) 555-01${(hash % 90 + 10)}`,
          confidence: GUESS_CONFIDENCE,
        });
      }
      // If known contact has no verified phone on file, omit to avoid hallucinating fake numbers
    }

    // 2. Company
    if (query.requestedFields.includes("company")) {
      let compValue = known?.company;
      if (!compValue) {
        const rawComp = query.company || "";
        if (rawComp.toLowerCase().includes("growthfor") || rawComp.toLowerCase().includes("forge")) {
          compValue = "The Growth Forge";
        } else {
          compValue = query.company || "Enterprise Inc";
        }
      }
      fieldsFound.push({
        field: "company",
        value: compValue,
        confidence: known?.company ? 0.96 : GUESS_CONFIDENCE,
      });
    }

    // 3. Industry — always a static placeholder, never a real lookup;
    // must never be presented at high confidence.
    if (query.requestedFields.includes("industry")) {
      fieldsFound.push({
        field: "industry",
        value: "B2B Marketing & Sales Intelligence",
        confidence: GUESS_CONFIDENCE,
      });
    }

    // 4. Employee Count — same: a static placeholder, not a real figure.
    if (query.requestedFields.includes("employee_count")) {
      fieldsFound.push({
        field: "employee_count",
        value: "25-50",
        confidence: GUESS_CONFIDENCE,
      });
    }

    const latency = 60;
    return this.createResult("success", fieldsFound, this.costPerCall, latency);
  }

  private handleSimulation(status: ProviderStatus, latency: number): EnrichmentResult {
    // Only a completed-but-empty search ("no_data") is billable. A transient
    // failure (rate limit, timeout, provider error) or a config failure
    // (auth/invalid input) means the call never actually produced anything
    // to charge for — matching how real vendors bill, and preventing the
    // retry layer from silently losing cost accounting on failed attempts.
    const cost = status === "no_data" ? this.costPerCall : 0;
    return this.createResult(status, [], cost, Math.max(latency, 40), {
      errorCode: status.toUpperCase(),
      errorMessage: `Simulated provider status: ${status}`,
    });
  }
}

/**
 * MockProviderC (ExecutiveGraph)
 * Focus: Verified LinkedIn URL & High-Confidence Contact Identity
 * Cost: $0.04
 */
export class MockProviderC extends BaseEnrichmentProvider {
  readonly id = "mock_c";
  readonly name = "MockProviderC (ExecutiveGraph)";
  readonly supportedFields: EnrichmentField[] = [
    "linkedin_url",
    "email",
    "phone",
    "title",
  ];
  readonly costPerCall = 0.04;

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();

    if (query.simulateStatus && query.simulateStatus !== "success") {
      return this.handleSimulation(query.simulateStatus, Date.now() - start);
    }

    const seed = getSeedKey(query);
    const hash = hashString(seed + "_mock_c");

    if (seed.includes("nodata_c")) {
      return this.createResult("no_data", [], this.costPerCall, 70, {
        errorCode: "NO_DATA",
      });
    }

    const fieldsFound: EnrichedAttributeResult[] = [];
    const known = getKnownContact(query);
    const fn = (query.firstName || "alex").trim();
    const ln = (query.lastName || "smith").trim();

    // 1. LinkedIn URL — a real profile link only for known ground-truth
    // contacts. Otherwise this falls back to a LinkedIn *search* link (never
    // a fabricated profile slug), and must carry low confidence so it's
    // never mistaken for a confirmed profile match.
    if (query.requestedFields.includes("linkedin_url")) {
      let linkedinValue = known?.linkedin_url;
      if (!linkedinValue) {
        const queryTerm = encodeURIComponent(
          [titleCase(fn), titleCase(ln), query.company || ""].filter(Boolean).join(" ")
        );
        linkedinValue = `https://www.linkedin.com/search/results/all/?keywords=${queryTerm}`;
      }
      fieldsFound.push({
        field: "linkedin_url",
        value: linkedinValue,
        confidence: known?.linkedin_url ? 0.98 : GUESS_CONFIDENCE,
      });
    }

    // 2. Email — only a genuine ground-truth match may ever be marked
    // `verified`. A pattern-guessed email (firstname.lastname@domain) is
    // never a checked result and must never claim verification, no matter
    // how plausible it looks.
    if (query.requestedFields.includes("email")) {
      let domain = known?.company_domain || query.companyDomain;
      if (!domain) {
        domain = query.company ? `${query.company.toLowerCase().replace(/\s+/g, "")}.com` : "example.com";
      }
      const emailValue = known?.email || `${fn.toLowerCase()}.${ln.toLowerCase()}@${domain}`;
      fieldsFound.push({
        field: "email",
        value: emailValue,
        confidence: known?.email ? 0.98 : GUESS_CONFIDENCE,
        verified: Boolean(known?.email),
      });
    }

    const latency = 70;
    return this.createResult("success", fieldsFound, this.costPerCall, latency);
  }

  private handleSimulation(status: ProviderStatus, latency: number): EnrichmentResult {
    // Only a completed-but-empty search ("no_data") is billable. A transient
    // failure (rate limit, timeout, provider error) or a config failure
    // (auth/invalid input) means the call never actually produced anything
    // to charge for — matching how real vendors bill, and preventing the
    // retry layer from silently losing cost accounting on failed attempts.
    const cost = status === "no_data" ? this.costPerCall : 0;
    return this.createResult(status, [], cost, Math.max(latency, 50), {
      errorCode: status.toUpperCase(),
      errorMessage: `Simulated provider status: ${status}`,
    });
  }
}
