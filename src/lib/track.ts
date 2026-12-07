"use client";

/**
 * First-party usage tracking (PRD §23). Events are batched and sent to /api/events,
 * which stores them in our own Postgres table — no third-party analytics.
 */

export type EventType =
  | "session_start"
  | "onboarding_complete"
  | "concept_view"
  | "quiz_answer"
  | "bookmark"
  | "unbookmark"
  | "mark_known"
  | "teach_more"
  | "feed_mode"
  | "sign_in"
  | "daily_goal_reached"
  | "slide_view"
  | "share"
  | "report";

interface TrackedEvent {
  /** unique id so a resent event is stored only once */
  eid: string;
  type: EventType;
  conceptId?: string;
  props?: Record<string, unknown>;
  sessionId: string;
  anonId: string;
  ts: number;
}

const ANON_KEY = "learnagram:anon";
/** events not yet confirmed by the server, kept across page loads */
const PENDING_KEY = "learnagram:pending-events";
const SESSION_KEY = "learnagram:session";
/** A new session starts after 30 minutes without activity. */
const SESSION_IDLE_MS = 30 * 60 * 1000;
const FLUSH_MS = 5000;
const MAX_QUEUE = 200;

let queue: TrackedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;
let memoryAnon: string | undefined;
let memorySession: { id: string; lastActive: number } | undefined;

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

function getAnonId() {
  try {
    let id = localStorage.getItem(ANON_KEY);
    if (!id) {
      id = uid();
      localStorage.setItem(ANON_KEY, id);
    }
    return id;
  } catch {
    return (memoryAnon ??= uid());
  }
}

/** Returns the current session id, starting a new session when idle too long. */
function getSession(now: number): { id: string; isNew: boolean } {
  let s = memorySession;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) s = JSON.parse(raw);
  } catch {}
  const isNew = !s || now - s.lastActive > SESSION_IDLE_MS;
  const next = { id: isNew ? uid() : s!.id, lastActive: now };
  memorySession = next;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  } catch {}
  return { id: next.id, isNew };
}

export function track(type: EventType, data: { conceptId?: string; props?: Record<string, unknown> } = {}) {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const anonId = getAnonId();
  const session = getSession(now);
  if (session.isNew && type !== "session_start") {
    queue.push({ eid: uid(), type: "session_start", sessionId: session.id, anonId, ts: now, props: { referrer: document.referrer || undefined } });
  }
  queue.push({ eid: uid(), type, ...data, sessionId: session.id, anonId, ts: now });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  listen();
  clearTimeout(timer);
  timer = setTimeout(flush, FLUSH_MS);
}

export function flush(pageClosing = false) {
  if (!queue.length) return;
  if (pageClosing) {
    // Browsers may drop requests from a closing page, so also keep the events on the device;
    // they are resent on the next visit and the server ignores duplicates (by eid).
    savePending(queue);
    const body = JSON.stringify({ events: queue.slice(0, 50) });
    navigator.sendBeacon?.("/api/events", new Blob([body], { type: "application/json" }));
    queue = [];
    return;
  }
  const batch = queue.splice(0, 50);
  fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: batch }), keepalive: true })
    .then((res) => {
      if (!res.ok && res.status >= 500) throw new Error(String(res.status));
    })
    .catch(() => {
      // offline or server error: put them back and try later
      queue = [...batch, ...queue].slice(-MAX_QUEUE);
    });
  if (queue.length) timer = setTimeout(flush, 0);
}

function savePending(events: TrackedEvent[]) {
  try {
    const prev = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]") as TrackedEvent[];
    const byId = new Map([...prev, ...events].map((e) => [e.eid, e]));
    localStorage.setItem(PENDING_KEY, JSON.stringify([...byId.values()].slice(-MAX_QUEUE)));
  } catch {}
}

/** Resend events saved when the page last closed. */
function restorePending() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return;
    localStorage.removeItem(PENDING_KEY);
    const saved = (JSON.parse(raw) as TrackedEvent[]).filter((e) => e && typeof e.eid === "string");
    queue = [...saved, ...queue].slice(-MAX_QUEUE);
    clearTimeout(timer);
    timer = setTimeout(flush, FLUSH_MS);
  } catch {}
}

function listen() {
  if (listening) return;
  listening = true;
  restorePending();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush(true);
    else restorePending(); // back in the app: send what was saved when it was hidden
  });
  window.addEventListener("pagehide", () => flush(true));
}

/** Call once on app start: resends events left over from the last visit. */
export function resumeTracking() {
  if (typeof window !== "undefined") listen();
}
