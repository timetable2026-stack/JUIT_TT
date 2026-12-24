import type { Metadata } from "next";
import { DeptPanel } from "@/components/DeptPanel";
import { getPublicPayload } from "@/lib/publicPayload";

export const revalidate = 60;
export const metadata: Metadata = { title: "HOD CSE — department timetable", robots: { index: false, follow: false } };

export default async function Page() {
  const payload = await getPublicPayload().catch(() => null);
  return <DeptPanel path="hodcse" initial={payload} />;
}
