import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getExhibition } from "@/lib/exhibitions";
import { getWork, type Work } from "@/lib/collection";
import { getPreviewIndex } from "@/lib/previews";
import ExhibitionWorksClient from "./ExhibitionWorksClient";
import { exhibitionDates } from "../../format";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const exhibition = await getExhibition(Number(id));
  if (!exhibition) return { title: "Exhibition Works Not Found" };
  return {
    title: `${exhibition.title} — Works`,
    description: `The ${exhibition.work_ids.length} works in ${exhibition.title}, in the Curator's order.`,
  };
}

export default async function ExhibitionWorksPage({ params }: PageProps) {
  const { id } = await params;
  const exhibition = await getExhibition(Number(id));
  if (!exhibition) notFound();

  const resolved = await Promise.all(exhibition.work_ids.map((wid) => getWork(wid)));
  const works = resolved.filter((w): w is Work => Boolean(w));
  const have = getPreviewIndex();

  return (
    <ExhibitionWorksClient
      exhibition={exhibition}
      works={works}
      previewIds={works.map((w) => w.id).filter((wid) => have.has(wid))}
      datesLabel={exhibitionDates(exhibition)}
    />
  );
}
