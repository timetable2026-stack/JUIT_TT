import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
export default function AppleIcon() {
  const logo = readFileSync(join(process.cwd(), "public", "juit-favicon.png")).toString("base64");
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#fff" }}>
      <img alt="" width={158} height={158} src={`data:image/png;base64,${logo}`} />
    </div>,
    size,
  );
}
