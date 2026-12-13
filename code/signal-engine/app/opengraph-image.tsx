import { ImageResponse } from "next/og";

export const alt = "Signal Engine — find who's worth a call right now";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#F6F4EF", color: "#1B1A17", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 52, height: 52, borderRadius: 16, background: "#1F6F54", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="34" height="34" viewBox="0 0 26 26" fill="none">
              <path d="M4.5 14.5h4l2.5-6 4 11 2.5-7 1.5 2h3" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div style={{ fontSize: 34, fontWeight: 600 }}>Signal Engine</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 88, lineHeight: 1.02, letterSpacing: -2, maxWidth: 940, fontFamily: "Georgia, serif" }}>
            Who&apos;s worth a call right now.
          </div>
          <div style={{ fontSize: 30, color: "#6B675F", maxWidth: 900, lineHeight: 1.35 }}>
            Funding, hiring, new subdomains, new repos, changed pricing pages — ranked, with the evidence for each.
          </div>
        </div>
      </div>
    ),
    size
  );
}
