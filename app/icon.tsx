import { ImageResponse } from "next/og";
export const size = { width: 512, height: 512 };
export const contentType = "image/png";
export default function Icon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(145deg, #162e73 0%, #2f61f0 58%, #6392ff 100%)", color: "#f8faff", fontSize: 220, fontWeight: 800, letterSpacing: -12, borderRadius: 96, fontFamily: "Arial" }}>TT</div>,
    size,
  );
}
