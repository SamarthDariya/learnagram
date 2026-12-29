"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useBackHandler } from "@/lib/backStack";
import { usePost } from "@/lib/content";
import type { FeedMode } from "@/lib/feed";
import { rememberOpenedPath } from "@/lib/openedPaths";
import { useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { ConceptDetail } from "./ConceptDetail";
import { ExploreView } from "./ExploreView";
import { Feed } from "./Feed";
import { BookmarkIcon, ChartIcon, CompassIcon, HomeIcon } from "./icons";
import { Onboarding } from "./Onboarding";
import { ProgressView } from "./ProgressView";
import { SavedView } from "./SavedView";
import { Sheet } from "./Sheet";

type Tab = "feed" | "explore" | "saved" | "progress";

export function AppShell() {
  const { state, hydrated } = useStore();
  const [tab, setTab] = useState<Tab>("feed");
  const [mode, setMode] = useState<FeedMode>({ kind: "discover" });
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2400);
  }, []);

  // "Open in the app" on a public post page, and links shared before those pages existed
  // (/?c=<post id>): open that concept, then tidy the address bar.
  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("c");
    if (!id) return;
    // the sheet opens once the post loads; an unknown id simply shows nothing
    if (/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) setSheetId(id);
    url.searchParams.delete("c");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [hydrated]);

  const { post: sheetConcept } = usePost(sheetId);

  // Back from any other screen (another tab, a topic/path/format feed) returns to the home feed (#16).
  useBackHandler(tab !== "feed" || mode.kind !== "discover", () => {
    setTab("feed");
    setMode({ kind: "discover" });
  });

  // Register the service worker so the site is installable and works offline.
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  const openFeed = (m: FeedMode) => {
    track("feed_mode", { props: { ...m } });
    if (m.kind === "path") rememberOpenedPath(m.pathId);
    setMode(m);
    setTab("feed");
  };

  if (!hydrated) return <div className="h-dvh" />;
  if (!state.onboarded)
    return (
      <div className="h-dvh">
        <Onboarding onStartPath={(p) => openFeed({ kind: "path", pathId: p.id, name: p.name, postIds: p.postIds })} />
      </div>
    );

  const views: Record<Tab, React.ReactNode> = {
    feed: (
      <Feed
        mode={mode}
        onBackToDiscover={() => setMode({ kind: "discover" })}
        onExplore={() => setTab("explore")}
        onChooseTrack={() => setTab("progress")}
        onOpenConcept={setSheetId}
        toast={toast}
      />
    ),
    explore: (
      <ExploreView active={tab === "explore"} onTopic={(topic) => openFeed({ kind: "topic", topic })} onPath={openFeed}
        onFormat={(format) => openFeed({ kind: "format", format })}
        onOpenConcept={setSheetId}
      />
    ),
    saved: <SavedView onOpenConcept={setSheetId} />,
    progress: <ProgressView active={tab === "progress"} onOpenConcept={setSheetId} onReview={() => openFeed({ kind: "review", startedAt: Date.now() })} />,
  };

  return (
    <div className="flex h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <main className="relative min-h-0 flex-1">
        {/* keep every view mounted so the feed keeps its scroll position across tabs */}
        {(Object.keys(views) as Tab[]).map((t) => (
          <div key={t} className={`absolute inset-0 ${t === tab ? "" : "invisible pointer-events-none"}`} aria-hidden={t !== tab}>
            {views[t]}
          </div>
        ))}
      </main>

      <nav className="shrink-0 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-4">
          <NavBtn active={tab === "feed"} label="Learn" onClick={() => (tab === "feed" ? setMode({ kind: "discover" }) : setTab("feed"))}>
            <HomeIcon filled={tab === "feed"} />
          </NavBtn>
          <NavBtn active={tab === "explore"} label="Explore" onClick={() => setTab("explore")}>
            <CompassIcon />
          </NavBtn>
          <NavBtn active={tab === "saved"} label="Saved" onClick={() => setTab("saved")}>
            <BookmarkIcon filled={tab === "saved"} />
          </NavBtn>
          <NavBtn active={tab === "progress"} label="Progress" onClick={() => setTab("progress")}>
            <ChartIcon />
          </NavBtn>
        </div>
      </nav>

      <Sheet open={!!sheetConcept} onClose={() => setSheetId(null)} title={sheetConcept?.title}>
        {sheetConcept && <ConceptDetail concept={sheetConcept} onOpen={setSheetId} />}
      </Sheet>

      {toastMsg && (
        <div className="anim-fade pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-50 flex justify-center px-4" role="status">
          <div className="rounded-full border border-line bg-surface-2 px-4 py-2.5 text-sm shadow-lg">{toastMsg}</div>
        </div>
      )}
    </div>
  );
}

function NavBtn({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "text-fg" : "text-muted"}`} aria-current={active ? "page" : undefined}>
      {children}
      {label}
    </button>
  );
}
