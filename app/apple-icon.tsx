import { ImageResponse } from "next/og";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(145deg, #162e73 0%, #2f61f0 58%, #6392ff 100%)", color: "#f8faff", fontSize: 80, fontWeight: 800, letterSpacing: -4, fontFamily: "Arial" }}>TT</div>,
    size,
  );
}
