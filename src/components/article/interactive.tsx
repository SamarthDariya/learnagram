"use client";

import type { QuickCheck as QC, SceneId } from "@/content/types";
import { QuickCheck } from "../QuickCheck";
import { Reel } from "../Reel";

/** The parts of a public post page that need JavaScript. They get only their own data, not the post. */

/** Reading a public page doesn't touch the reader's progress, so the answer isn't recorded. */
export function ArticleQuiz({ q }: { q: QC }) {
  return <QuickCheck q={q} startOpen onAnswer={() => {}} />;
}

export function ArticleDiagram({ visual, color }: { visual: { scene: SceneId; steps: string[] }; color: string }) {
  return (
    <div className="h-96">
      <Reel visual={visual} color={color} active />
    </div>
  );
}
