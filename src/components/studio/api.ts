import type { PostDraft } from "@/content/parsePost";
import type { Concept, Post, PostStatus, PostTemplate, TopicId } from "@/content/types";

/** Client side of the Studio API (src/app/api/studio). Same shapes as src/lib/server/studioStore.ts. */

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; problems: string[] };

async function call<T>(url: string, method = "GET", body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: data as T };
    return { ok: false, status: res.status, error: data.error ?? "error", problems: data.problems ?? [] };
  } catch {
    return { ok: false, status: 0, error: "offline", problems: ["Couldn't reach the server. Check your connection and try again."] };
  }
}

export interface ListItem {
  id: string;
  title: string;
  topic: TopicId;
  templateId: string;
  creatorId: string;
  status: PostStatus;
  version: number;
  hook: string;
  updatedAt: string;
  reports: number;
}

export type BulkPublishResult = { id: string; ok: true; version: number } | { id: string; ok: false; problems: string[] };

export interface ImportReport {
  /** the batch's series (#65) */
  series: string;
  problems: string[];
  /** rows imported before series existed that this import takes over */
  joins: { posts: string[]; concepts: string[]; paths: string[] };
  warnings: string[];
  posts: { id: string; action: "create" | "update" | "skip"; reason?: string; notReady: string[] }[];
  concepts: { id: string; action: "create" | "exists"; differs?: string[] }[];
  /** `published`: how many of the path's posts are published now */
  paths: { id: string; name: string; action: "create" | "update"; posts: number; published: number }[];
}

export interface Loaded {
  post: Post;
  updatedAt: string;
  versions: { version: number; createdAt: string; publishedBy: string | null }[];
  reports: { v: number | null; reason: string; slide: string | null; at: string }[];
}

export const studio = {
  list: () => call<{ posts: ListItem[] }>("/api/studio/posts"),
  meta: () => call<{ templates: PostTemplate[]; concepts: Concept[] }>("/api/studio/meta"),
  get: (id: string) => call<Loaded>(`/api/studio/posts/${encodeURIComponent(id)}`),
  create: (post: PostDraft) => call<{ updatedAt: string }>("/api/studio/posts", "POST", post),
  save: (post: PostDraft, base: string) => call<{ updatedAt: string }>(`/api/studio/posts/${encodeURIComponent(post.id)}`, "PUT", { post, base }),
  publish: (post: PostDraft, base: string) => call<{ updatedAt: string; version: number }>(`/api/studio/posts/${encodeURIComponent(post.id)}/publish`, "POST", { post, base }),
  setStatus: (id: string, status: PostStatus, base: string) => call<{ updatedAt: string }>(`/api/studio/posts/${encodeURIComponent(id)}/status`, "POST", { status, base }),
  publishMany: (posts: { id: string; base: string }[]) => call<{ results: BulkPublishResult[] }>("/api/studio/publish", "POST", { posts }),
  importBatch: (batch: unknown, write: boolean, replaceEdited = false) =>
    call<{ report: ImportReport; written: boolean }>("/api/studio/import", "POST", { batch, write, replaceEdited }),
  createConcept: (c: Concept) => call<{ concept: Concept }>("/api/studio/concepts", "POST", c),
};

export const STATUS_LABEL: Record<PostStatus, string> = { draft: "Draft", in_review: "Ready for review", published: "Published", rejected: "Rejected" };
export const STATUS_STYLE: Record<PostStatus, string> = {
  draft: "bg-surface-2 text-muted",
  in_review: "bg-accent/20 text-accent",
  published: "bg-good/20 text-good",
  rejected: "bg-bad/20 text-bad",
};
