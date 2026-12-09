/** Link and media rules shared by the post rules (src/content/postRules.ts) and the renderers. */

export const isHttps = (url: string) => /^https:\/\/[^\s]+$/.test(url);

/** a file served by the app itself: "/x.png", but not "//host/x.png" (another site) or "/\\host" */
export const isLocalPath = (url: string) => /^\/(?![/\\])[^\s]*$/.test(url);

/**
 * What a renderer may put in an href or src. Published posts already pass postProblems, but drafts
 * are shown in the Studio preview before that check, so the renderers check again.
 */
export const safeLink = (url: string | undefined) => (url && isHttps(url) ? url : undefined);
export const safeMedia = (url: string | undefined) => (url && (isHttps(url) || isLocalPath(url)) ? url : undefined);
