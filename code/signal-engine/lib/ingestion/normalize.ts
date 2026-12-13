import type { NormalizedSignal, RawSignal, SignalType } from "@/lib/types";

/** Keyword → signal_type. Checked in order; first match wins. Phrase-level
 * (not single words) to avoid over-matching unrelated content. */
const TYPE_KEYWORDS: Array<[SignalType, string[]]> = [
  ["funding", ["raises $", "raised $", "funding round", "series a", "series b", "series c", "seed round"]],
  ["hiring", ["is hiring", "we're hiring", "hiring sdr", "hiring ae", "join our team", "we are hiring"]],
  ["leadership_change", ["joins as", "appoints", "new ceo", "new cro", "new vp", "steps down", "names new"]],
  ["product_launch", ["launches", "announcing", "introducing", "now available", "unveils"]],
  ["expansion", ["opens new office", "expands to", "expansion into", "opens office", "expands operations"]],
  ["tech_adoption", ["migrates to", "adopts", "partners with", "integration with", "partnership with"]],
];

export function classifySignalType(title: string, description: string): SignalType {
  const haystack = `${title} ${description}`.toLowerCase();
  for (const [type, keywords] of TYPE_KEYWORDS) {
    if (keywords.some((kw) => haystack.includes(kw))) return type;
  }
  return "news_mention";
}

const COMPANY_SUFFIXES = /\b(inc|llc|ltd|corp|corporation|co|company)\.?\b/gi;

export function normalizeCompanyName(name: string): string {
  return name.replace(COMPANY_SUFFIXES, "").replace(/\s+/g, " ").trim();
}

/** Trailing words to strip off a captured phrase — press-release headlines
 * capitalize the verb too ("Fifth Dimension Raises", "Mintlify Raises
 * Series B"), which a Title-Case regex alone can't tell apart from the
 * company name itself. */
const TRAILING_STRIP_WORDS = new Set([
  "raises",
  "raise",
  "raised",
  "announces",
  "announced",
  "names",
  "appoints",
  "hires",
  "launches",
  "launch",
  "unveils",
  "closes",
  "secures",
  "lands",
  "opens",
  "expands",
  "operations",
  "partnership",
  "series",
  "funding",
  "round",
  "new",
]);

const MONTHS = [
  "january", "february", "march", "april", "may", "june", "july",
  "august", "september", "october", "november", "december",
];

/** Words that are never a company name on their own — headline noise like
 * "Series A", "What Is Series Funding?" that slip past broad SERP/news
 * searches for intent phrases. Common English function words (pronouns,
 * auxiliaries, question words) make up most of this — a broad SERP/news
 * search returns plenty of headlines that start with a capitalized
 * sentence opener ("We just raised...", "Why Nuzzel..."), not a company
 * name, and those recur constantly regardless of which specific source
 * surfaced them. */
const JUNK_STANDALONE_WORDS = new Set([
  "series", "funding", "round", "what", "is", "the", "new", "startup", "startups",
  "everyone", "someone", "anybody", "nobody", "anyone",
  "exhibit", "disrupt", "summit", "conference", "expo", "awards", "report", "guide",
  "here", "there", "this", "that", "why", "how", "who", "when", "where", "which",
  // Pronouns and other sentence-starting function words.
  "i", "we", "you", "he", "she", "they", "it", "my", "your", "his", "her", "their",
  "our", "us", "them", "tell", "ask", "show", "just", "came", "went", "looking",
  "high", "low", "double", "then", "so", "if", "an", "a", "and", "but", "or",
  "are", "was", "were", "am", "will", "would", "can", "could", "should",
  "do", "does", "did", "has", "have", "had", "hiring",
  ...MONTHS,
]);

function isJunkWord(word: string): boolean {
  return word.length <= 1 || JUNK_STANDALONE_WORDS.has(word.toLowerCase());
}

/** Whole phrases that are never a company — a broad SERP/news search for
 * intent phrases ("company opens new office", "names new CRO") surfaces
 * plenty of headlines that are about a place, a public figure, or an
 * event rather than a specific company. Not exhaustive — a curated,
 * bounded blocklist for the recurring offenders, not real NER. */
const US_STATES = [
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut",
  "delaware", "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa",
  "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts", "michigan",
  "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada",
  "new hampshire", "new jersey", "new mexico", "north carolina", "north dakota",
  "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina",
  "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "washington",
  "west virginia", "wisconsin", "wyoming",
];

const KNOWN_NON_COMPANY_PHRASES = new Set([
  // Places that recur constantly in "opens new office in X" / "expands to X" headlines.
  "singapore", "london", "paris", "berlin", "tokyo", "dubai", "india", "china",
  "america", "usa", "uk", "europe", "asia", "canada", "australia", "africa",
  "new york", "san francisco", "los angeles", "chicago", "boston", "seattle",
  ...US_STATES,
  // Public figures who show up constantly in tech news but aren't a company.
  "bill gates", "elon musk", "sam altman", "mark zuckerberg", "satya nadella",
  "sundar pichai", "jeff bezos", "tim cook", "jensen huang",
  // Recurring event/publication names, not companies.
  "techcrunch disrupt", "davos", "web summit", "sxsw",
]);

function isKnownNonCompany(name: string): boolean {
  return KNOWN_NON_COMPANY_PHRASES.has(name.toLowerCase());
}

/** Best-effort company name extraction from a headline. Looks for a
 * leading Title-Case phrase (works well for "Acme raises $10M" style
 * headlines), strips a trailing capitalized verb the regex couldn't
 * distinguish from the name, and rejects the result if every remaining
 * word is generic filler rather than an actual name. Returns null when
 * nothing plausible was found — callers must drop the signal rather than
 * invent a company that isn't there. */
function extractCompanyName(title: string, watchedCompany?: string): string | null {
  if (watchedCompany) return watchedCompany;

  const leadingPhrase = title.match(/^([A-Z][A-Za-z0-9&.]*(?:\s+[A-Z][A-Za-z0-9&.]*){0,2})\b/);
  if (!leadingPhrase?.[1]) return null;

  const words = leadingPhrase[1].split(/\s+/);
  while (words.length > 1 && TRAILING_STRIP_WORDS.has(words[words.length - 1]!.toLowerCase())) {
    words.pop();
  }

  if (words.every(isJunkWord)) return null;

  const candidate = normalizeCompanyName(words.join(" "));
  if (isKnownNonCompany(candidate)) return null;
  return candidate;
}

/** Guesses a domain from a company name when none was scraped directly.
 * This is a placeholder, not a verified domain — entity resolution and
 * enrichment treat it as low-confidence and can overwrite it. */
export function guessDomain(companyName: string): string | null {
  const slug = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();
  if (slug.length < 2) return null;
  return `${slug}.com`;
}

const VALID_SIGNAL_TYPES = new Set<SignalType>([
  "hiring", "funding", "leadership_change", "product_launch", "expansion", "news_mention", "tech_adoption", "other",
]);

/** Returns null when no plausible company name could be extracted — the
 * caller drops the signal rather than attributing it to a made-up or
 * generic "company". */
export function normalizeSignal(raw: RawSignal): NormalizedSignal | null {
  const watchedCompany =
    typeof raw.raw_data.watched_company === "string" ? raw.raw_data.watched_company : undefined;
  const companyName = extractCompanyName(raw.title, watchedCompany);
  if (!companyName) return null;

  // A source that already knows exactly what kind of signal it found (e.g.
  // a certificate-transparency hit or a detected tech stack) can say so
  // directly instead of hoping classifySignalType's keyword list happens
  // to match its wording.
  const forcedType =
    typeof raw.raw_data.signal_type === "string" && VALID_SIGNAL_TYPES.has(raw.raw_data.signal_type as SignalType)
      ? (raw.raw_data.signal_type as SignalType)
      : undefined;

  return {
    company_name: companyName,
    domain: guessDomain(companyName),
    signal_type: forcedType ?? classifySignalType(raw.title, raw.description),
    signal_title: raw.title.trim(),
    signal_description: raw.description.trim(),
    source_url: raw.url,
    source_name: raw.source_name,
    detected_at: new Date().toISOString(),
    published_at: raw.published_at,
    raw_data: raw.raw_data,
  };
}

export function normalizeSignals(raws: RawSignal[]): NormalizedSignal[] {
  return raws.map(normalizeSignal).filter((s): s is NormalizedSignal => s !== null);
}
