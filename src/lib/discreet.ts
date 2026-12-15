import type { Block, PostView } from "@/content/types";

/**
 * Discreet mode (/discreet): a post shown as a markdown file in a code editor, so a laptop screen
 * looks like ordinary work to someone walking past. Pure, so the layout is testable; the editor
 * itself is src/components/discreet/DiscreetEditor.tsx.
 */

export type LineKind = "meta" | "h1" | "h2" | "quote" | "text" | "list" | "fence" | "code" | "table" | "blank";
export interface Line {
  kind: LineKind;
  text: string;
}

/** The file name shown in the explorer and the tab, e.g. "replication-lag.md". */
export const fileName = (post: Pick<PostView, "id">) => `${post.id}.md`;

const blank: Line = { kind: "blank", text: "" };
const para = (text: string, kind: LineKind = "text"): Line[] => text.split("\n").map((t) => (t.trim() ? { kind, text: t } : blank));
const heading = (text: string): Line[] => [blank, { kind: "h2", text: `## ${text}` }];
/** a markdown quote: every line gets its ">", blank lines inside included, so it stays one quote */
const quote = (text: string): Line[] => text.split("\n").map((t) => ({ kind: "quote", text: t.trim() ? `> ${t}` : ">" }));

function blockLines(b: Block, post: PostView): Line[] {
  switch (b.type) {
    case "summary":
      return [...heading(b.label), ...para(post.summary)];
    case "takeaway":
      return [...heading("Takeaway"), ...para(post.takeaway)];
    case "text":
      return [...heading(b.label), ...para(b.body)];
    case "list":
      return [...heading(b.label), ...b.items.map((i): Line => ({ kind: "list", text: `- ${i}` }))];
    case "timeline":
      return [...heading(b.label), ...b.items.map((i): Line => ({ kind: "list", text: `- ${i.time}: ${i.event}` }))];
    case "stats":
      return [...heading(b.label), ...b.items.map((i): Line => ({ kind: "list", text: `- ${i.value}: ${i.label}` }))];
    case "code": {
      const lang = b.language === "text" || b.language === "code" ? "" : b.language;
      return [
        ...heading(b.label),
        { kind: "fence", text: "```" + lang },
        ...b.code.split("\n").map((t): Line => ({ kind: "code", text: t })),
        { kind: "fence", text: "```" },
        ...(b.note ? [blank, ...quote(b.note)] : []),
      ];
    }
    case "compare": {
      const rows = Math.max(...b.sides.map((s) => s.points.length));
      return [
        ...heading(b.label),
        { kind: "table", text: `| ${b.sides.map((s) => s.name).join(" | ")} |` },
        { kind: "table", text: `|${b.sides.map(() => "---").join("|")}|` },
        ...Array.from({ length: rows }, (_, r): Line => ({ kind: "table", text: `| ${b.sides.map((s) => s.points[r] ?? "").join(" | ")} |` })),
      ];
    }
    case "choice":
      return [...heading(b.label), ...b.options.map((o): Line => ({ kind: "list", text: `- ${o.name}: ${o.text}` }))];
    case "diagram":
      return [...heading("Diagram"), ...b.steps.map((s, i): Line => ({ kind: "list", text: `${i + 1}. ${s}` }))];
    case "image":
      return [blank, { kind: "text", text: `![${b.alt}](${b.src})` }, ...(b.caption ? para(b.caption) : [])];
    case "video":
      return [blank, { kind: "text", text: `[video: ${b.alt}](${b.src})` }];
  }
}

/**
 * The whole post as markdown lines: front matter, title, hook, every block in order, then
 * "Go deeper" and the source. The quick check is interactive, so the editor draws it after these.
 */
export function postLines(post: PostView): Line[] {
  const lines: Line[] = [
    { kind: "meta", text: "---" },
    { kind: "meta", text: `topic: ${post.topic}` },
    { kind: "meta", text: `format: ${post.format.id}` },
    { kind: "meta", text: `level: ${post.difficulty}` },
    { kind: "meta", text: "---" },
    blank,
    { kind: "h1", text: `# ${post.title}` },
    blank,
    ...quote(post.hook),
  ];
  for (const b of post.blocks) lines.push(...blockLines(b, post));
  if (post.deeper) lines.push(...heading("Go deeper"), ...para(post.deeper));
  if (post.source) lines.push(blank, { kind: "text", text: `Source: [${post.source.title}](${post.source.url})` });
  return lines;
}
