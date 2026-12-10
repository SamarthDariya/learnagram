import type { PostTemplate } from "./types";

/**
 * Built-in formats. They're seeded into the post_templates table (and updated from here on
 * every seed run); new formats can be added as data without code.
 * Slots are matched in order; see src/content/postRules.ts.
 */
export const BUILT_IN_TEMPLATES: PostTemplate[] = [
  {
    id: "concept",
    name: "Concept",
    plural: "Concepts",
    emoji: "💡",
    coverHint: "A 30-second read",
    requiresSource: false,
    builtIn: true,
    slots: [
      { type: "diagram", optional: true, hint: "Animated diagram drawn in code" },
      { type: "image", optional: true, repeat: true },
      { type: "video", optional: true, repeat: true },
      { type: "summary", label: "How it works", hint: "50–120 words" },
      { type: "code", label: "Example", hint: "Code, or language \"text\" for worked numbers" },
      { type: "takeaway" },
    ],
  },
  {
    id: "deep-dive",
    name: "Deep dive",
    plural: "Deep dives",
    emoji: "🔬",
    coverHint: "One idea, step by step",
    requiresSource: false,
    builtIn: true,
    slots: [
      { type: "diagram", optional: true, hint: "Animated diagram drawn in code" },
      { type: "summary", label: "The idea", hint: "The short version, a few sentences", maxLines: 10 },
      { type: "text", repeat: true, hint: "One step per slide, as many slides as needed; short slides read faster than big paragraphs", maxLines: 10 },
      { type: "code", label: "Example", optional: true, hint: "Code, or language \"text\" for worked numbers" },
      { type: "list", label: "Pitfalls", optional: true, minItems: 2, maxItems: 5 },
      { type: "takeaway" },
    ],
  },
  {
    id: "incident",
    name: "Incident",
    plural: "Incidents",
    emoji: "🚨",
    coverHint: "A real outage, retold",
    requiresSource: true,
    builtIn: true,
    slots: [
      { type: "summary", label: "In short" },
      { type: "timeline", label: "Timeline", minItems: 3, maxItems: 6, hint: "Short beats with times" },
      { type: "text", label: "Root cause" },
      { type: "text", label: "How they fixed it" },
      { type: "list", label: "Lessons", minItems: 2, maxItems: 5 },
    ],
  },
  {
    id: "case-study",
    name: "Case study",
    plural: "Case studies",
    emoji: "📈",
    coverHint: "How they did it",
    requiresSource: true,
    builtIn: true,
    slots: [
      { type: "text", label: "The problem" },
      { type: "stats", label: "In numbers", minItems: 2, maxItems: 4 },
      { type: "list", label: "What they did", minItems: 2, maxItems: 6 },
      { type: "text", label: "Result" },
      { type: "takeaway" },
    ],
  },
  {
    id: "spot-the-bug",
    name: "Spot the bug",
    plural: "Spot the bug",
    emoji: "🐛",
    coverHint: "Can you find it?",
    requiresSource: false,
    builtIn: true,
    slots: [
      { type: "code", label: "Find the bug", hint: "Note: \"Think first, then swipe →\"" },
      { type: "code", label: "The bug", hint: "Same code with the bug lines highlighted, and the explanation as a note" },
      { type: "code", label: "The fix" },
      { type: "takeaway" },
    ],
  },
  {
    id: "versus",
    name: "X vs Y",
    plural: "X vs Y",
    emoji: "⚔️",
    coverHint: "Which would you pick?",
    requiresSource: false,
    builtIn: true,
    slots: [
      { type: "compare", label: "Side by side", minItems: 2, maxItems: 3 },
      { type: "choice", label: "When to pick which", minItems: 2, maxItems: 3 },
      { type: "text", label: "The trap" },
      { type: "takeaway" },
    ],
  },
];
