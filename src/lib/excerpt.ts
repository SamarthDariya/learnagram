/** The start of a text on one line, cut at a word, for descriptions in search results and previews. */
export function excerpt(text: string, max = 160): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** Symbols missing from the share pictures' built-in font, which would draw an empty box. */
const SPELLED: Record<string, string> = {
  "→": "->", "←": "<-", "≤": "<=", "≥": ">=", "≠": "!=", "≈": "about ", "∞": "infinity", "∑": "sum ", "√": "square root of ",
  "π": "pi", "Σ": "sum ", "σ": "sigma", "μ": "mu", "θ": "theta", "λ": "lambda", "α": "alpha", "β": "beta", "ε": "epsilon", "Δ": "delta ",
};
const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿ";

/** A post's text for its share picture: 10¹⁸ becomes 10^18 and ₹20 becomes Rs 20. */
export function pictureText(text: string): string {
  return text
    .replace(/₹\s*/g, "Rs ")
    // ¹²³⁴ are in the font (x², 10⁴); a run with any other raised character is written out
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿ]+/g, (run) => (/^[¹²³⁴]+$/.test(run) ? run : `^${[...run].map((c) => "0123456789-n"[RAISED.indexOf(c)]).join("")}`))
    .replace(/[→←≤≥≠≈∞∑√πΣσμθλαβεΔ]/g, (c) => SPELLED[c]);
}

/** Public address of a post, for shares and links between posts. */
export const postPath = (id: string) => `/p/${encodeURIComponent(id)}`;
