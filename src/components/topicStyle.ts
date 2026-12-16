import type { TopicId } from "@/content/types";

/** Accent colour per topic, used for chips and the glow at the top of each card. */
export const TOPIC_COLOR: Record<TopicId, string> = {
  fundamentals: "#38bdf8",
  dsa: "#a3e635",
  backend: "#a78bfa",
  databases: "#34d399",
  "system-design": "#f472b6",
  infrastructure: "#fbbf24",
  practices: "#fb923c",
  electrostatics: "#facc15",
  "current-electricity": "#4ade80",
  magnetism: "#f87171",
  optics: "#22d3ee",
  markets: "#60a5fa",
  "stock-analysis": "#2dd4bf",
  derivatives: "#c084fc",
  "personal-finance": "#4ade80",
  "money-tax": "#fb923c",
  "fixed-income": "#facc15",
  "risk-psychology": "#f87171",
  "ml-math": "#38bdf8",
  "ml-basics": "#34d399",
  "deep-learning": "#c084fc",
  llms: "#f472b6",
  "ai-engineering": "#fbbf24",
  mlops: "#fb923c",
};
