import type { LearningPath, Topic } from "./types";

export const TOPICS: Topic[] = [
  { id: "fundamentals", name: "Programming", emoji: "🧠", blurb: "Concurrency, memory, data structures" },
  { id: "backend", name: "Backend", emoji: "🔌", blurb: "HTTP, APIs, auth, webhooks" },
  { id: "databases", name: "Databases", emoji: "🗄️", blurb: "Indexes, transactions, scaling data" },
  { id: "system-design", name: "System Design", emoji: "🏗️", blurb: "Caching, queues, distributed systems" },
  { id: "infrastructure", name: "Infrastructure", emoji: "☁️", blurb: "Containers, CI/CD, observability" },
  { id: "practices", name: "Eng Practices", emoji: "🛠️", blurb: "Git, testing, code quality" },
];

export const topicById = (id: string) => TOPICS.find((t) => t.id === id);

export const PATHS: LearningPath[] = [
  {
    id: "system-design-101",
    name: "System Design 101",
    topic: "system-design",
    description: "From a single server to a distributed system, one step at a time.",
    conceptIds: [
      "http-basics",
      "horizontal-scaling",
      "load-balancing",
      "caching",
      "cache-invalidation",
      "db-replication",
      "message-queues",
      "sharding",
      "rate-limiting",
      "cap-theorem",
      "circuit-breaker",
    ],
  },
  {
    id: "databases-core",
    name: "Database Essentials",
    topic: "databases",
    description: "What every backend engineer should know about the database under their app.",
    conceptIds: ["db-index", "n-plus-one", "acid", "isolation-levels", "db-replication", "sharding"],
  },
  {
    id: "api-design",
    name: "Building Good APIs",
    topic: "backend",
    description: "HTTP, REST and the details that make APIs safe to call.",
    conceptIds: ["http-basics", "http-status-codes", "rest", "idempotency", "authn-vs-authz", "webhooks", "rate-limiting"],
  },
];
