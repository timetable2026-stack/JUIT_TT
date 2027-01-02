// The faculty, section, room and course pages are the same page for a different kind of thing.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntityPage } from "./EntityPage";
import { describeEntity, entityExists, liveData, seoPath, type Entity } from "@/lib/seo";
import { safeDecode } from "@/lib/text";

interface Props { params: Promise<{ id: string }> }

export function entityRoute(kind: Entity["kind"]) {
  async function generateMetadata({ params }: Props): Promise<Metadata> {
    const id = safeDecode((await params).id);
    const live = await liveData();
    if (!live || !entityExists(live.data, kind, id)) return { title: "Not found", robots: { index: false } };
    const d = describeEntity(live.data, kind, id, live.versionId);
    return { title: d.title, description: d.description, alternates: { canonical: seoPath(kind, id) }, openGraph: { title: d.title, description: d.description, type: "article", modifiedTime: live.publishedAt } };
  }
  async function Page({ params }: Props) {
    const id = safeDecode((await params).id);
    const live = await liveData();
    if (!live || !entityExists(live.data, kind, id)) notFound();
    return <EntityPage data={live.data} kind={kind} id={id} versionId={live.versionId} publishedAt={live.publishedAt} />;
  }
  return { generateMetadata, Page };
}
