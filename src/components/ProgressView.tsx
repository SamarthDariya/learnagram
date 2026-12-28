"use client";

import { topicsIn, trackById, TRACKS } from "@/content/topics";
import type { Difficulty } from "@/content/types";
import { computeStreak, todayKey, useStore } from "@/lib/store";
import { deleteAccountAndSignOut, GoogleButton, SignInTerms, signOutAndClear, useAccount } from "./Account";
import { FlameIcon } from "./icons";
import { usePublishedTracks } from "./usePublishedTracks";
import { NeedsWork } from "./NeedsWork";
import { useSummary } from "./useSummary";
import { TOPIC_COLOR } from "./topicStyle";

const GOAL_OPTIONS: (number | null)[] = [5, 10, 20, null];

/** Lightweight progress, not an LMS dashboard (PRD §11). */
export function ProgressView({ active, onReview, onOpenConcept }: { active: boolean; onReview: () => void; onOpenConcept: (postId: string) => void }) {
  const { state, updateSettings, reset, clearLocal } = useStore();
  const account = useAccount();
  const signedIn = account.status === "authenticated";
  const streak = computeStreak(state.days);
  const today = state.days[todayKey()]?.length ?? 0;
  const learned = Object.keys(state.progress).length;
  const answered = Object.values(state.progress).filter((p) => p.lastCorrect !== undefined);
  const accuracy = answered.length ? Math.round((answered.filter((p) => p.lastCorrect).length / answered.length) * 100) : null;
  const summary = useSummary(active);
  const due = summary?.due ?? 0;
  const isPublished = usePublishedTracks(active);

  // last 7 days strip
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { label: d.toLocaleDateString(undefined, { weekday: "narrow" }), n: state.days[todayKey(d)]?.length ?? 0 };
  });
  const weekMax = Math.max(1, ...week.map((w) => w.n));

  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pt-4 pb-6">
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <h1 className="text-2xl font-bold">Progress</h1>

        <AccountCard />

        <div className="grid grid-cols-3 gap-3">
          <Stat value={<span className="flex items-center gap-1 text-orange-400"><FlameIcon className="h-5 w-5" />{streak}</span>} label="day streak" />
          <Stat value={`${today}${state.dailyGoal ? `/${state.dailyGoal}` : ""}`} label="today" />
          <Stat value={learned} label="learned" />
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="mb-3 text-sm font-semibold">Last 7 days</p>
          <div className="flex items-end gap-2">
            {week.map((w, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-[72px] w-full items-end">
                  <div className="brand-gradient w-full rounded-md" style={{ height: `${Math.max(w.n ? 4 : 0, (w.n / weekMax) * 72)}px` }} title={`${w.n} concepts`} />
                </div>
                <span className="text-xs text-muted">{w.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">
            {accuracy !== null ? `Quick-check accuracy: ${accuracy}%. ` : ""}
            {summary?.offline
              ? `You're offline. Due reviews saved on this phone: ${due}.`
              : due > 0
                ? `${due} concept${due === 1 ? "" : "s"} due for review.`
                : "No reviews due right now."}
          </p>
          {due > 0 && (
            <button onClick={onReview} className="brand-gradient mt-3 w-full rounded-full py-3 font-semibold text-white">
              Review now ({due})
            </button>
          )}
        </div>

        <NeedsWork key={state.track} missed={summary?.missed} onOpen={onOpenConcept} />

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="mb-3 text-sm font-semibold">Topics</p>
          <div className="grid gap-3">
            {topicsIn(state.track).map((t) => {
              const { total, done } = summary?.topics[t.id] ?? { total: 0, done: 0 };
              return (
                <div key={t.id}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>
                      {t.emoji} {t.name}
                    </span>
                    <span className="text-muted tabular-nums">
                      {summary ? `${done}/${total}` : ""}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: TOPIC_COLOR[t.id] }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="mb-3 text-sm font-semibold">Settings</p>
          <p className="mb-2 text-xs text-muted">Learning</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {/* the chosen track stays listed even while it has no posts */}
            {TRACKS.filter((t) => t.id === state.track || isPublished(t.id)).map((t) => (
              <Chip key={t.id} on={state.track === t.id} onClick={() => updateSettings({ track: t.id })}>
                {t.emoji} {t.name}
              </Chip>
            ))}
          </div>
          <p className="mb-2 text-xs text-muted">Level</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {([1, 2, 3] as Difficulty[]).map((l) => (
              <Chip key={l} on={state.level === l} onClick={() => updateSettings({ level: l })}>
                {trackById(state.track).levels[l].label}
              </Chip>
            ))}
          </div>
          <p className="mb-2 text-xs text-muted">Daily goal</p>
          <div className="flex flex-wrap gap-2">
            {GOAL_OPTIONS.map((g) => (
              <Chip key={String(g)} on={state.dailyGoal === g} onClick={() => updateSettings({ dailyGoal: g })}>
                {g ? `${g} concepts` : "No limit"}
              </Chip>
            ))}
          </div>
          <p className="mt-5 text-xs text-muted">
            {signedIn ? "Progress is saved to your account and synced across devices." : "Progress is stored on this device."}
          </p>
          <button
            onClick={() => {
              const msg = signedIn
                ? "Reset all progress, bookmarks and settings in your account and on this device?"
                : "Reset all progress, bookmarks and settings on this device?";
              // when signed in, the reset syncs to the account and other devices
              if (confirm(msg)) reset();
            }}
            className="mt-3 text-sm text-bad underline-offset-2 hover:underline"
          >
            Reset progress
          </button>
          {signedIn && (
            <button
              onClick={() => {
                if (!confirm("Delete your account? Your synced progress, bookmarks and settings are removed for good. This can't be undone.")) return;
                deleteAccountAndSignOut(clearLocal).catch(() => alert("Couldn't delete your account. Check your connection and try again."));
              }}
              className="mt-3 block text-sm text-bad underline-offset-2 hover:underline"
            >
              Delete account
            </button>
          )}
        </div>
        <LegalLinks />
      </div>
    </div>
  );
}

function AccountCard() {
  const account = useAccount();
  const { clearLocal } = useStore();
  if (account.status === "disabled" || account.status === "loading") return null;

  if (account.status === "unauthenticated") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-4">
        <p className="font-semibold">Keep your progress safe</p>
        <p className="mt-1 mb-3 text-sm text-muted">Sign in to sync your streak, bookmarks and reviews across devices. What you&apos;ve learned here comes with you.</p>
        <GoogleButton className="w-full" />
        <SignInTerms />
      </div>
    );
  }

  if (account.status !== "authenticated") return null;
  const { user } = account;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
      {user.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.image} alt="" className="h-10 w-10 rounded-full" referrerPolicy="no-referrer" />
      ) : (
        <div className="brand-gradient flex h-10 w-10 items-center justify-center rounded-full font-bold text-white">{(user.name ?? user.email ?? "?")[0]}</div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{user.name ?? user.email}</p>
        <p className="text-xs text-good">✓ Synced to your account</p>
      </div>
      <button
        onClick={() => {
          if (confirm("Sign out? Your progress stays in your account and is removed from this device.")) signOutAndClear(clearLocal);
        }}
        className="rounded-full border border-line px-3 py-1.5 text-sm text-muted"
      >
        Sign out
      </button>
    </div>
  );
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3 text-center">
      <div className="flex justify-center text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-accent bg-accent/15" : "border-line"}`}>
      {children}
    </button>
  );
}

function LegalLinks() {
  return (
    <p className="text-center text-xs text-muted">
      <a href="/privacy" className="underline-offset-2 hover:underline">
        Privacy
      </a>
      {" · "}
      <a href="/terms" className="underline-offset-2 hover:underline">
        Terms
      </a>
    </p>
  );
}
