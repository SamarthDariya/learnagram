import type { SceneId } from "./types";

/**
 * The diagrams drawn in code (src/visuals), as plain data: how many steps each has, so a post
 * can be checked for one caption per step without loading the drawing code. A test keeps this in
 * step with the scenes themselves.
 */
export const SCENES: Record<SceneId, { name: string; steps: number }> = {
  "http-request": { name: "HTTP request", steps: 4 },
  "load-balancer": { name: "Load balancer", steps: 4 },
  "cache-aside": { name: "Cache-aside", steps: 5 },
  "db-index": { name: "Database index", steps: 4 },
  "message-queue": { name: "Message queue", steps: 4 },
  "rate-limiter": { name: "Rate limiter", steps: 4 },
  coulomb: { name: "Coulomb's law", steps: 4 },
  "field-lines": { name: "Field lines", steps: 4 },
  gauss: { name: "Gauss's law", steps: 4 },
  capacitor: { name: "Capacitor", steps: 4 },
  drift: { name: "Drift velocity", steps: 4 },
  kirchhoff: { name: "Kirchhoff's laws", steps: 4 },
  wheatstone: { name: "Wheatstone bridge", steps: 4 },
  lorentz: { name: "Lorentz force", steps: 4 },
  faraday: { name: "Faraday's law", steps: 4 },
  tir: { name: "Total internal reflection", steps: 4 },
};
