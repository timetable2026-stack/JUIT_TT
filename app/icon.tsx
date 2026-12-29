import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  const logo = readFileSync(join(process.cwd(), "public", "juit-favicon.png")).toString("base64");
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%" }}>
      <img alt="" width={512} height={512} src={`data:image/png;base64,${logo}`} />
    </div>,
    size,
  );
}
