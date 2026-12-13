import fs from "fs";
import path from "path";

const domains = [
  "novatech.ai",
  "synthetix.io",
  "apexscale.dev",
  "vertexflow.co",
  "cloudstrata.net",
  "luminarypulse.org",
  "orbitguard.tech",
  "hyperlayer.app",
  "beaconstack.co",
  "quantumleap.ai",
  "zenithdata.io",
  "prismmatrix.dev",
  "vectordrive.co",
  "fluxioncore.io",
  "auroraops.net"
];

const firstNames = [
  "Elena", "Marcus", "Sophia", "David", "Chloe", "Arjun", "Zara", "Liam",
  "Amara", "Gabriel", "Siddharth", "Aaliyah", "Kaito", "Maya", "Julian", "Freja",
  "Nico", "Camila", "Darius", "Isla", "Kenji", "Fatima", "Rowan", "Tariq"
];

const lastNames = [
  "Vance", "Chen", "Kowalski", "Sterling", "O'Connor", "Patel", "Lindqvist", "Mercer",
  "Alvarez", "Nakamura", "Dubois", "Sinclair", "Holloway", "Reyes", "Thorne", "Bhatt",
  "Berg", "Castillo", "Winter", "Al-Mansoor", "Zhao", "Novak", "Adeyemi", "Morrison"
];

const titles = [
  "VP of Revenue Operations",
  "Chief Marketing Officer",
  "Director of Sales Development",
  "Head of Growth",
  "VP of Engineering",
  "Chief Revenue Officer",
  "Senior Demand Gen Manager",
  "GTM Engineering Architect",
  "Product Marketing Director",
  "Head of Business Development"
];

interface ContactRow {
  first_name: string;
  last_name: string;
  company: string;
  company_domain: string;
  title: string;
  email: string;
  phone: string;
  linkedin_url: string;
  notes?: string;
}

const rows: ContactRow[] = [];

for (let i = 0; i < 100; i++) {
  const fn = firstNames[i % firstNames.length];
  const ln = lastNames[(i * 3 + 7) % lastNames.length];
  const domain = domains[i % domains.length];
  const company = domain.split(".")[0].toUpperCase() + " Labs";
  const title = titles[i % titles.length];

  let email = "";
  let phone = "";
  let linkedin = "";

  // Pattern variations to demonstrate engine capabilities:
  if (i < 20) {
    // 1-20: Pre-existing email, demonstrates cache hit & verification
    email = `${fn.toLowerCase()}.${ln.toLowerCase()}@${domain}`;
    if (i % 2 === 0) phone = `+1 (555) 010-${(1000 + i).toString().slice(1)}`;
  } else if (i < 40) {
    // 21-40: Missing email and phone, Provider A finds email, Provider B finds phone
    // (Standard field-level multi-provider waterfall)
  } else if (i < 55) {
    // 41-55: Provider A has NO_DATA (seed keyword nodata_a), Waterfall falls back to Provider B
    fn.concat("_nodata_a");
  } else if (i < 70) {
    // 56-70: Only LinkedIn URL missing, queries Provider C
    email = `${fn.toLowerCase()}@${domain}`;
    phone = `+1 (415) 555-01${i}`;
  } else if (i < 85) {
    // 71-85: Verification testing - Risky and Undeliverable emails
    if (i % 2 === 0) {
      email = `invalid-user-${i}@${domain}`; // Triggers undeliverable
    } else {
      email = `contact@${domain}`; // Triggers catch-all / risky
    }
  } else if (i < 95) {
    // 86-95: High-value enterprise prospects requiring all 4 fields enriched
  } else {
    // 96-100: Edge cases / partial inputs (e.g. only company domain and title)
  }

  rows.push({
    first_name: fn,
    last_name: ln,
    company,
    company_domain: domain,
    title,
    email,
    phone,
    linkedin_url: linkedin,
  });
}

// Convert to CSV
const csvHeaders = ["first_name", "last_name", "company", "company_domain", "title", "email", "phone", "linkedin_url"];
const csvLines = [csvHeaders.join(",")];

for (const r of rows) {
  const line = [
    `"${r.first_name}"`,
    `"${r.last_name}"`,
    `"${r.company}"`,
    `"${r.company_domain}"`,
    `"${r.title}"`,
    `"${r.email}"`,
    `"${r.phone}"`,
    `"${r.linkedin_url}"`,
  ].join(",");
  csvLines.push(line);
}

fs.writeFileSync(path.join(process.cwd(), "data", "sample-contacts-100.csv"), csvLines.join("\n"));
console.log("Generated data/sample-contacts-100.csv with 100 fictional contacts.");
