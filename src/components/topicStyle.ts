import type { TopicId } from "@/content/types";

/** Accent colour per topic, used for chips and the glow at the top of each card. */
export const TOPIC_COLOR: Record<TopicId, string> = {
  fundamentals: "#38bdf8",
  backend: "#a78bfa",
  databases: "#34d399",
  "system-design": "#f472b6",
  infrastructure: "#fbbf24",
  practices: "#fb923c",
};

export const LEVEL_LABEL = { 1: "Beginner", 2: "Intermediate", 3: "Advanced" } as const;
