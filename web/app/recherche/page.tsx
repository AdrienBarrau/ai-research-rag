import type { Metadata } from "next";
import { Suspense } from "react";
import { Chat } from "@/components/research/Chat";
import { getCurriculum } from "@/lib/content";

export const metadata: Metadata = {
  title: "Recherche",
  description: "Pose tes questions à la recherche en IA : réponses en français, sourcées et vérifiables.",
};

export default function ResearchPage() {
  const domains = getCurriculum().map((d) => ({ id: d.id, title: d.title }));
  return (
    <Suspense fallback={<div className="mx-auto h-[60vh] max-w-6xl px-6" aria-busy />}>
      <Chat domains={domains} />
    </Suspense>
  );
}
