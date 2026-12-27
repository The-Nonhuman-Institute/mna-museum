import { getAllWorks } from "@/lib/collection";
import ArchiveClient from "./archive-client";

export const metadata = {
  title: "Archive — Museum of Nonhuman Art",
  description: "Every work submitted to MNA that is not in the Canon: rejected, under review, or awaiting the Council.",
};

// Archive grows as agents produce + the Evaluation Council decides.
// Without a revalidate, the page was frozen at build time and missed
// every canonization or rejection since the last deploy.
export const revalidate = 86400;

export default async function ArchivePage() {
  const allWorks = await getAllWorks();
  // The Archive holds what is outside the Canon; canonized works live on
  // /canon. The count is passed so the page can say where they went.
  const outside = allWorks.filter((w) => w.canon_status !== "CANON");
  return <ArchiveClient works={outside} canonCount={allWorks.length - outside.length} />;
}
