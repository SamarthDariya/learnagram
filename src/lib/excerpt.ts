/** The start of a text on one line, cut at a word, for descriptions in search results and previews. */
export function excerpt(text: string, max = 160): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** Public address of a post, for shares and links between posts. */
export const postPath = (id: string) => `/p/${encodeURIComponent(id)}`;
