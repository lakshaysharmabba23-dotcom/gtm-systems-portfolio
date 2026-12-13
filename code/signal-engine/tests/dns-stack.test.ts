import { describe, expect, it } from "vitest";
import { parseDnsStack } from "@/lib/enrichment/dns-stack";

describe("parseDnsStack", () => {
  it("identifies Google Workspace from MX records", () => {
    expect(parseDnsStack({ mx: ["aspmx.l.google.com.", "alt2.aspmx.l.google.com"], txt: [] })).toEqual(["Google Workspace"]);
  });

  it("identifies Microsoft 365 from MX", () => {
    expect(parseDnsStack({ mx: ["acme-com.mail.protection.outlook.com"], txt: [] })).toContain("Microsoft 365");
  });

  it("reads the tools allowed to send mail out of an SPF record", () => {
    const spf = "v=spf1 include:_spf.google.com include:sendgrid.net include:mktomail.com include:123.spf.hubspotemail.net ~all";
    const tools = parseDnsStack({ mx: [], txt: [spf] });
    expect(tools).toEqual(expect.arrayContaining(["Google Workspace", "SendGrid", "Marketo", "HubSpot"]));
  });

  it("reads domain-verification tokens", () => {
    const tools = parseDnsStack({
      mx: [],
      txt: ["atlassian-domain-verification=abc123", "docusign=1234-5678", "stripe-verification=deadbeef", "google-site-verification=xyz"],
    });
    expect(tools).toEqual(expect.arrayContaining(["Atlassian", "DocuSign", "Stripe"]));
    expect(tools).not.toContain("google-site-verification");
  });

  it("reports each tool once and ignores records it does not recognise", () => {
    const tools = parseDnsStack({ mx: ["aspmx.l.google.com"], txt: ["v=spf1 include:_spf.google.com ~all", "some-random-token=1"] });
    expect(tools).toEqual(["Google Workspace"]);
  });

  it("does not match a lookalike host that merely contains a known name", () => {
    expect(parseDnsStack({ mx: ["mail.notgoogle.com.evil.io"], txt: [] })).toEqual([]);
  });
});
