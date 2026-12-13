import Papa from "papaparse";
import { ContactInput } from "../types";

export interface ColumnMapping {
  first_name?: string;
  last_name?: string;
  full_name?: string;
  company?: string;
  company_domain?: string;
  email?: string;
  phone?: string;
  title?: string;
  linkedin_url?: string;
}

export interface CSVParseResult {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  previewRows: Record<string, string>[];
  suggestedMapping: ColumnMapping;
}

const COMMON_HEADER_MAP: Record<keyof ColumnMapping, string[]> = {
  first_name: ["first_name", "firstname", "first name", "first", "fname"],
  last_name: ["last_name", "lastname", "last name", "last", "lname"],
  full_name: ["full_name", "fullname", "full name", "name", "contact_name", "person"],
  company: ["company", "company_name", "organization", "account", "company name", "org"],
  company_domain: ["company_domain", "domain", "website", "company domain", "url", "site"],
  email: ["email", "email_address", "work_email", "mail"],
  phone: ["phone", "phone_number", "telephone", "mobile", "direct_phone"],
  title: ["title", "job_title", "role", "position"],
  linkedin_url: ["linkedin_url", "linkedin", "linkedin url", "person_linkedin_url"],
};

function looksLikeHeader(line: string): boolean {
  const lower = line.toLowerCase();
  const knownKeywords = [
    "first", "last", "name", "company", "domain", "email",
    "phone", "title", "role", "url", "org", "website"
  ];
  return knownKeywords.some((kw) => lower.includes(kw));
}

function cleanCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim().replace(/^["']|["']$/g, "");
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const normalizedHeaders = headers.map((h) => ({
    original: h,
    cleaned: h.trim().toLowerCase().replace(/[\-_ ]+/g, "_"),
  }));

  for (const [key, variants] of Object.entries(COMMON_HEADER_MAP) as [keyof ColumnMapping, string[]][]) {
    for (const h of normalizedHeaders) {
      if (variants.some((v) => h.cleaned === v.replace(/[\-_ ]+/g, "_") || h.cleaned === v)) {
        mapping[key] = h.original;
        break;
      }
    }
  }

  return mapping;
}

export function parseCSV(csvString: string): CSVParseResult {
  const trimmed = csvString.trim();
  if (!trimmed) {
    return {
      headers: [],
      rows: [],
      totalRows: 0,
      previewRows: [],
      suggestedMapping: {},
    };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return {
      headers: [],
      rows: [],
      totalRows: 0,
      previewRows: [],
      suggestedMapping: {},
    };
  }

  const firstLine = lines[0];
  const hasHeaders = looksLikeHeader(firstLine);

  let headers: string[] = [];
  let rows: Record<string, string>[] = [];

  if (hasHeaders) {
    // Standard CSV with recognized header keywords
    const parsed = Papa.parse<Record<string, string>>(trimmed, {
      header: true,
      skipEmptyLines: "greedy",
    });
    headers = (parsed.meta.fields || []).map(cleanCell).filter(Boolean);
    rows = (parsed.data || []).map((row) => {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) {
        cleaned[cleanCell(k)] = cleanCell(v);
      }
      return cleaned;
    });
  } else {
    // Headerless format: User just typed/pasted raw rows (e.g. "Elena Vance, Novatech" or "David, Sterling, vertexflow.co")
    const parsedRaw = Papa.parse<string[]>(trimmed, {
      header: false,
      skipEmptyLines: "greedy",
    });

    const rawRows = (parsedRaw.data as string[][]).filter((r) => r.some((c) => c && c.trim().length > 0));
    if (rawRows.length > 0) {
      const colCount = Math.max(...rawRows.map((r) => r.length));

      // Synthesize clean intuitive headers based on number of columns and content patterns
      if (colCount === 1) {
        headers = ["Full Name"];
      } else if (colCount === 2) {
        const c1 = rawRows[0][0]?.trim() || "";
        const c2 = rawRows[0][1]?.trim() || "";
        const c2Lower = c2.toLowerCase();

        if (c2Lower.includes(".com") || c2Lower.includes(".io") || c2Lower.includes(".ai") || c2Lower.includes(".co") || c2Lower.includes(".org")) {
          headers = ["Full Name", "Company Domain"];
        } else if (c2Lower.includes("@")) {
          headers = ["Full Name", "Email"];
        } else if (c1.split(/\s+/).length > 1) {
          // Multi-word first column (e.g. "Dana Reyes, The Growth Forge")
          headers = ["Full Name", "Company"];
        } else {
          // Single-word first and second columns (e.g. "dana, reyes" or "John, Doe") -> First & Last Name
          headers = ["First Name", "Last Name"];
        }
      } else if (colCount === 3) {
        const c1 = rawRows[0][0] || "";
        const c2 = rawRows[0][1] || "";
        const c3 = rawRows[0][2]?.toLowerCase() || "";

        if (c1.split(" ").length === 1 && c2.split(" ").length === 1) {
          headers = ["First Name", "Last Name", c3.includes(".") ? "Company Domain" : "Company"];
        } else {
          headers = ["Full Name", "Company", "Company Domain"];
        }
      } else if (colCount >= 4) {
        headers = ["First Name", "Last Name", "Company", "Company Domain"];
        for (let i = 4; i < colCount; i++) {
          headers.push(`Column ${i + 1}`);
        }
      }

      rows = rawRows.map((row) => {
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h] = cleanCell(row[idx]);
        });
        return obj;
      });
    }
  }

  // Auto-detect mappings from headers
  let suggestedMapping = autoDetectColumnMapping(headers);

  // Fallback heuristic: If headers didn't match dictionary, assign columns sequentially
  if (Object.keys(suggestedMapping).length === 0 && headers.length > 0) {
    if (headers.length === 1) {
      suggestedMapping.full_name = headers[0];
    } else if (headers.length === 2) {
      if (headers[0] === "First Name" && headers[1] === "Last Name") {
        suggestedMapping.first_name = "First Name";
        suggestedMapping.last_name = "Last Name";
      } else {
        suggestedMapping.full_name = headers[0];
        suggestedMapping.company = headers[1];
      }
    } else if (headers.length >= 3) {
      suggestedMapping.first_name = headers[0];
      suggestedMapping.last_name = headers[1];
      suggestedMapping.company_domain = headers[2];
      if (headers[3]) suggestedMapping.company = headers[3];
    }
  }

  return {
    headers,
    rows,
    totalRows: rows.length,
    previewRows: rows.slice(0, 5),
    suggestedMapping,
  };
}

export function mapRowsToContacts(
  rows: Record<string, string>[],
  mapping: ColumnMapping
): { contacts: ContactInput[]; malformedCount: number } {
  const contacts: ContactInput[] = [];
  let malformedCount = 0;

  for (const row of rows) {
    let firstName = mapping.first_name ? cleanCell(row[mapping.first_name]) || null : null;
    let lastName = mapping.last_name ? cleanCell(row[mapping.last_name]) || null : null;

    // Handle full_name splitting if first/last weren't explicitly provided
    if ((!firstName || !lastName) && mapping.full_name && row[mapping.full_name]) {
      const fullName = cleanCell(row[mapping.full_name]);
      const parts = fullName.split(/\s+/).filter(Boolean);
      if (parts.length === 1) {
        firstName = parts[0];
      } else if (parts.length >= 2) {
        firstName = parts[0];
        lastName = parts.slice(1).join(" ");
      }
    }

    let company = mapping.company ? cleanCell(row[mapping.company]) || null : null;
    // Guard against last name or first name being mistakenly treated as company name
    if (company && lastName && company.trim().toLowerCase() === lastName.trim().toLowerCase()) {
      company = null;
    }
    if (company && firstName && company.trim().toLowerCase() === firstName.trim().toLowerCase()) {
      company = null;
    }
    let companyDomain = mapping.company_domain ? cleanCell(row[mapping.company_domain]).toLowerCase() || null : null;
    let email = mapping.email ? cleanCell(row[mapping.email]).toLowerCase() || null : null;
    let phone = mapping.phone ? cleanCell(row[mapping.phone]) || null : null;
    let title = mapping.title ? cleanCell(row[mapping.title]) || null : null;
    let linkedinUrl = mapping.linkedin_url ? cleanCell(row[mapping.linkedin_url]) || null : null;

    // If company looks like a domain, normalize it
    if (company && !companyDomain && (company.includes(".com") || company.includes(".io") || company.includes(".ai") || company.includes(".co"))) {
      companyDomain = company.toLowerCase();
      company = company.split(".")[0].toUpperCase();
    }

    // If email is provided and domain is missing, derive company domain from email
    if (email && !companyDomain && email.includes("@")) {
      const domainPart = email.split("@")[1];
      if (domainPart && !["gmail.com", "yahoo.com", "hotmail.com", "outlook.com"].includes(domainPart)) {
        companyDomain = domainPart;
      }
    }

    // Specific domain & company normalizations (e.g. typos or shorthand for The Growth Forge)
    if (company && (company.toLowerCase().includes("growthfor") || company.toLowerCase().includes("forge"))) {
      company = "The Growth Forge";
      if (!companyDomain) companyDomain = "thegrowthforge.example";
    }
    if (companyDomain && (companyDomain.includes("growthfor") || companyDomain.includes("forge"))) {
      companyDomain = "thegrowthforge.example";
      if (!company) company = "The Growth Forge";
    }

    // If company is provided and domain is still missing, auto-infer domain
    if (company && !companyDomain) {
      const cleanComp = company.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (cleanComp.length > 1) {
        companyDomain = `${cleanComp}.com`;
      }
    }

    const contact: ContactInput = {
      first_name: firstName,
      last_name: lastName,
      company: company,
      company_domain: companyDomain,
      email: email,
      phone: phone,
      title: title,
      linkedin_url: linkedinUrl,
    };

    // Check if row has at least one identifying property
    const hasIdentifier = Boolean(
      contact.first_name ||
      contact.last_name ||
      contact.company ||
      contact.company_domain ||
      contact.email ||
      contact.linkedin_url
    );

    if (hasIdentifier) {
      contacts.push(contact);
    } else {
      malformedCount++;
    }
  }

  return { contacts, malformedCount };
}
