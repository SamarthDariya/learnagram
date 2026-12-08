"use client";

import { useEffect, useState } from "react";
import type { SceneId } from "@/content/types";
import type { SceneDef } from "./kit";

/**
 * Diagram code is split by subject and loaded only when a post that needs it is about to show,
 * so the page doesn't carry every diagram. Add a new subject as its own file and loader here.
 */

type Group = () => Promise<Record<string, SceneDef>>;
const se: Group = () => import("./scenes").then((m) => m.SE_SCENES);
const physics: Group = () => import("./physics").then((m) => m.PHYSICS_SCENES);

/** Which file each scene lives in. Every SceneId must be listed (checked by the type and by tests). */
export const SCENE_GROUP: Record<SceneId, Group> = {
  "http-request": se,
  "load-balancer": se,
  "cache-aside": se,
  "db-index": se,
  "message-queue": se,
  "rate-limiter": se,
  coulomb: physics,
  "field-lines": physics,
  gauss: physics,
  capacitor: physics,
  drift: physics,
  kirchhoff: physics,
  wheatstone: physics,
  lorentz: physics,
  faraday: physics,
  tir: physics,
};

const loaded = new Map<SceneId, SceneDef>();

export async function loadScene(id: SceneId): Promise<SceneDef | undefined> {
  const hit = loaded.get(id);
  if (hit) return hit;
  const def = (await SCENE_GROUP[id]?.())?.[id];
  if (def) loaded.set(id, def);
  return def;
}

/** The scene once its code has loaded; undefined until then (or if it failed to load). */
export function useScene(id: SceneId): SceneDef | undefined {
  // state only triggers a re-render when the code arrives; the cache is the source of truth
  const [, setDef] = useState(() => loaded.get(id));
  useEffect(() => {
    let live = true;
    loadScene(id)
      .then((d) => live && setDef(d))
      .catch(() => {
        // offline and never loaded: the reel shows its captions without the drawing
      });
    return () => {
      live = false;
    };
  }, [id]);
  return loaded.get(id);
}
