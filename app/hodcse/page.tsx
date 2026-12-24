import type { Metadata } from "next";
import { DeptPanel } from "@/components/DeptPanel";
import { panelByPath } from "@/lib/dept";
import { getPublicPayload } from "@/lib/publicPayload";

export const revalidate = 60;
export const metadata: Metadata = { title: "HOD CSE — department timetable", robots: { index: false, follow: false } };

export default async function Page() {
  const panel = panelByPath("hodcse")!;
  const payload = await getPublicPayload().catch(() => null);
  return <DeptPanel panel={panel} initial={payload} />;
}
