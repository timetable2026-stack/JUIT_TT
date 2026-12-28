import { ImageResponse } from "next/og";
export const runtime = "nodejs";
export const alt = "JUIT Timetable — Time Table Committee";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "radial-gradient(ellipse 80% 420px at 50% -80px, rgba(76,125,255,0.18), transparent 70%), linear-gradient(180deg,#11131a 0%,#0b0c0f 100%)", color: "#f3f5fa", fontFamily: "Arial" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <div style={{ width: 88, height: 88, borderRadius: 22, background: "linear-gradient(145deg,#162e73 0%,#2f61f0 58%,#6392ff 100%)", color: "#f8faff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 44, fontWeight: 800 }}>TT</div>
        <div style={{ fontSize: 30, opacity: 0.9, color: "#d4d9e3" }}>Time Table Committee · Jaypee University of Information Technology, Solan</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ fontSize: 84, fontWeight: 800, lineHeight: 1.05, color: "#f3f5fa" }}>JUIT Timetable</div>
        <div style={{ fontSize: 36, opacity: 0.88, color: "#8faeff" }}>Faculty, section and room timetables — always the current version</div>
      </div>
      <div style={{ display: "flex", gap: 18, fontSize: 26, opacity: 0.78, color: "#8f97a8" }}><span>Change alerts</span><span>·</span><span>Daily reminders</span><span>·</span><span>Excel download</span><span>·</span><span>Calendar feed</span></div>
    </div>,
    size,
  );
}
