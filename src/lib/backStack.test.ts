import { describe, expect, it } from "vitest";
import { BackStack } from "./backStack";

/** A fake browser history: entries above the page's own one, plus the popstate the browser would fire. */
function setup() {
  const log: string[] = [];
  let depth = 0; // 0 = the page's own entry, 1 = ours
  const queue: (() => void)[] = [];
  const history = {
    push: () => {
      depth++;
      log.push("push");
    },
    back: () => {
      log.push("back");
      depth--;
      queue.push(() => s.onPop(depth > 0)); // popstate arrives later
    },
  };
  const s: BackStack = new BackStack(history, (fn) => queue.push(fn));
  /** run everything queued (scheduled syncs and popstates) */
  const flush = () => {
    while (queue.length) queue.shift()!();
  };
  /** the user presses back */
  const userBack = () => {
    if (depth === 0) return "left the app";
    depth--;
    s.onPop(depth > 0);
    flush();
    return "stayed";
  };
  return { s, log, flush, userBack, depth: () => depth };
}

describe("BackStack", () => {
  it("pushes one entry when leaving home, however many screens follow", () => {
    const t = setup();
    const offExplore = t.s.add(() => {}, 0);
    t.flush();
    offExplore();
    const offSaved = t.s.add(() => {}, 0); // Explore → Saved in one update
    t.flush();
    expect(t.log).toEqual(["push"]);
    expect(t.depth()).toBe(1);
    offSaved();
  });

  it("back runs the handler, and back on home leaves", () => {
    const t = setup();
    let off: (() => void) | null = null;
    const goHome = () => {
      off?.();
      off = null;
    };
    off = t.s.add(goHome, 0);
    t.flush();
    expect(t.userBack()).toBe("stayed");
    expect(off).toBeNull();
    expect(t.depth()).toBe(0);
    expect(t.userBack()).toBe("left the app");
  });

  it("going home by the tab bar takes the entry off, so back then leaves", () => {
    const t = setup();
    let ran = false;
    const off = t.s.add(() => (ran = true), 0);
    t.flush();
    off();
    t.flush();
    expect(t.log).toEqual(["push", "back"]);
    expect(ran).toBe(false); // our own back() doesn't count as the user's
    expect(t.depth()).toBe(0);
    expect(t.userBack()).toBe("left the app");
  });

  it("a sheet closes first, then back goes home", () => {
    const t = setup();
    const closed: string[] = [];
    let offScreen: (() => void) | null = null;
    let offSheet: (() => void) | null = null;
    offScreen = t.s.add(() => {
      closed.push("screen");
      offScreen?.();
    }, 0);
    offSheet = t.s.add(() => {
      closed.push("sheet");
      offSheet?.();
    }, 1);
    t.flush();
    expect(t.depth()).toBe(1);
    expect(t.userBack()).toBe("stayed");
    expect(closed).toEqual(["sheet"]);
    expect(t.depth()).toBe(1); // pushed again: still on Explore
    expect(t.userBack()).toBe("stayed");
    expect(closed).toEqual(["sheet", "screen"]);
    expect(t.depth()).toBe(0);
    expect(t.userBack()).toBe("left the app");
  });

  it("sheet priority wins even when the screen registered later", () => {
    const t = setup();
    const ran: string[] = [];
    t.s.add(() => ran.push("sheet"), 1);
    t.s.add(() => ran.push("screen"), 0);
    t.flush();
    t.userBack();
    expect(ran).toEqual(["sheet"]);
  });

  it("leaving home again while our back() is still in flight ends with one entry", () => {
    const t = setup();
    const off = t.s.add(() => {}, 0);
    t.flush();
    off();
    t.s.sync(); // back() called, popstate not yet arrived
    t.s.add(() => {}, 0);
    t.flush();
    expect(t.log).toEqual(["push", "back", "push"]);
    expect(t.depth()).toBe(1);
  });

  it("a reload on our entry takes it off", () => {
    const t = setup();
    t.s.adoptCurrent(true);
    // the fake starts at depth 0; pretend the page reloaded on our entry
    t.flush();
    expect(t.log).toEqual(["back"]);
  });
});
