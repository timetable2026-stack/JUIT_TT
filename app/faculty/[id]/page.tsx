import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntityPage } from "@/components/EntityPage";
import { describeEntity, entityExists, liveData, seoPath, SEO_REVALIDATE } from "@/lib/seo";

export const revalidate = SEO_REVALIDATE;
const KIND = "faculty" as const;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const id = decodeURIComponent((await params).id);
  const live = await liveData();
  if (!live || !entityExists(live.data, KIND, id)) return { title: "Not found", robots: { index: false } };
  const d = describeEntity(live.data, KIND, id, live.versionId);
  return { title: d.title, description: d.description, alternates: { canonical: seoPath(KIND, id) }, openGraph: { title: d.title, description: d.description, type: "article", modifiedTime: live.publishedAt } };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const live = await liveData();
  if (!live || !entityExists(live.data, KIND, id)) { notFound(); return null; }
  return <EntityPage data={live.data} kind={KIND} id={id} versionId={live.versionId} publishedAt={live.publishedAt} />;
}
