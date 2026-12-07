"use client";

import { SessionProvider, signIn, signOut, useSession } from "next-auth/react";
import { createContext, useContext, useEffect, useRef } from "react";
import { sameState } from "@/lib/merge";
import type { UserState } from "@/lib/state";
import { useStore } from "@/lib/store";
import { track } from "@/lib/track";

/**
 * Optional Google account (PRD §18). The app is fully usable signed out; signing in
 * merges this device's progress into the account and keeps devices in sync.
 */

type Account =
  | { status: "disabled" }
  | { status: "loading" | "unauthenticated" }
  | { status: "authenticated"; user: { id: string; name?: string | null; email?: string | null; image?: string | null } };

const AccountContext = createContext<Account>({ status: "disabled" });
export const useAccount = () => useContext(AccountContext);

export function AccountProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  if (!enabled) return <AccountContext.Provider value={{ status: "disabled" }}>{children}</AccountContext.Provider>;
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <SessionBridge>{children}</SessionBridge>
    </SessionProvider>
  );
}

function SessionBridge({ children }: { children: React.ReactNode }) {
  const { data, status } = useSession();
  const value: Account = status === "authenticated" && data?.user?.id ? { status, user: data.user } : { status: status === "authenticated" ? "loading" : status };
  return (
    <AccountContext.Provider value={value}>
      {children}
      <SyncManager />
    </AccountContext.Provider>
  );
}

const SYNC_DEBOUNCE_MS = 3000;

/** Set when the Google button is pressed; the first sync after the redirect back counts the sign-in. */
const SIGN_IN_KEY = "learnagram:signing-in";
const SIGN_IN_MAX_MS = 10 * 60 * 1000;

/*
 * Sign-out guard. Bumped when the user signs out: a sync that started before that is
 * ignored when it returns, and no new sync starts until the next sign-in (which reloads
 * the page). Otherwise an in-flight sync could put the account's data back on a shared device.
 */
let syncEpoch = 0;
let syncBlocked = false;

async function postState(state: UserState): Promise<UserState | null> {
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state }),
  });
  if (!res.ok) return null;
  return (await res.json()).state as UserState;
}

/** Pushes local changes (debounced) and merges the server copy back in. */
function SyncManager() {
  const account = useAccount();
  const { state, hydrated, mergeRemote } = useStore();
  const lastSynced = useRef<UserState | null>(null);
  const inFlight = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const userId = account.status === "authenticated" ? account.user.id : null;

  const sync = useRef(async () => {
    if (inFlight.current || syncBlocked) return;
    inFlight.current = true;
    const epoch = syncEpoch;
    try {
      const merged = await postState(stateRef.current);
      if (merged && epoch === syncEpoch && !syncBlocked) {
        lastSynced.current = merged;
        mergeRemoteRef.current(merged);
      }
    } catch {
      // offline: try again on the next change or focus
    } finally {
      inFlight.current = false;
      // changes made while the request was in flight get their own sync
      if (!syncBlocked && lastSynced.current && !sameState(stateRef.current, lastSynced.current)) {
        setTimeout(() => sync.current(), SYNC_DEBOUNCE_MS);
      }
    }
  });
  const mergeRemoteRef = useRef(mergeRemote);
  mergeRemoteRef.current = mergeRemote;

  // first sync after sign-in: merges this device's anonymous progress into the account
  useEffect(() => {
    if (!userId || !hydrated) return;
    lastSynced.current = null;
    // count a sign-in only when the user just came back from Google, not on every page load
    try {
      const started = Number(localStorage.getItem(SIGN_IN_KEY));
      if (started) {
        localStorage.removeItem(SIGN_IN_KEY);
        if (Date.now() - started < SIGN_IN_MAX_MS) track("sign_in");
      }
    } catch {}
    sync.current();
  }, [userId, hydrated]);

  // push local changes
  useEffect(() => {
    if (!userId || !hydrated || !lastSynced.current) return;
    if (sameState(state, lastSynced.current)) return;
    const t = setTimeout(() => sync.current(), SYNC_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [state, userId, hydrated]);

  // pick up changes from other devices when coming back to the app
  useEffect(() => {
    if (!userId) return;
    const onVisible = () => document.visibilityState === "visible" && sync.current();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId]);

  return null;
}

export function signInWithGoogle() {
  try {
    localStorage.setItem(SIGN_IN_KEY, String(Date.now()));
  } catch {}
  return signIn("google");
}

/** Sign out and clear this device's copy (it's safe in the account). */
export async function signOutAndClear(clearLocal: () => void) {
  syncBlocked = true;
  syncEpoch++;
  clearLocal();
  await signOut({ redirect: false });
  clearLocal(); // again, in case anything landed while signing out
}

/** Delete the account on the server, then sign out and clear this device. */
export async function deleteAccountAndSignOut(clearLocal: () => void) {
  syncBlocked = true;
  syncEpoch++;
  const res = await fetch("/api/account", { method: "DELETE" });
  if (!res.ok) {
    syncBlocked = false;
    throw new Error(`delete failed: ${res.status}`);
  }
  await signOutAndClear(clearLocal);
}

export function GoogleButton({ label = "Continue with Google", className = "" }: { label?: string; className?: string }) {
  return (
    <button
      onClick={() => signInWithGoogle()}
      className={`flex items-center justify-center gap-2 rounded-full bg-white px-4 py-3 text-sm font-semibold text-neutral-900 ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.7-3.8h-4v3.1A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8z" />
      </svg>
      {label}
    </button>
  );
}

export function SignInTerms() {
  return (
    <p className="mt-3 text-center text-xs text-muted">
      By signing in you agree to the{" "}
      <a href="/terms" className="underline">
        Terms
      </a>{" "}
      and{" "}
      <a href="/privacy" className="underline">
        Privacy policy
      </a>
      .
    </p>
  );
}
