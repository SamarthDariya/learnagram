import type { Difficulty, LearningPath, Subject, SubjectId, Topic, TopicId, TrackId } from "./types";

export interface Track {
  id: TrackId;
  name: string;
  emoji: string;
  blurb: string;
  levels: Record<Difficulty, { label: string; desc: string }>;
  /** placeholder for Explore's search box */
  searchHint: string;
}

export const TRACKS: Track[] = [
  {
    id: "se",
    name: "Software Engineering",
    emoji: "💻",
    blurb: "Backend, databases, system design",
    levels: {
      1: { label: "Beginner", desc: "Student or early in my career" },
      2: { label: "Intermediate", desc: "I ship production code" },
      3: { label: "Advanced", desc: "I design systems" },
    },
    searchHint: "Search concepts or topics, like caching",
  },
  {
    id: "jee",
    name: "JEE · Class 12 Physics",
    emoji: "⚛️",
    blurb: "Electrostatics, current, magnetism, optics",
    levels: {
      1: { label: "NCERT basics", desc: "Just started the chapter" },
      2: { label: "JEE Main", desc: "Done NCERT, solving Main questions" },
      3: { label: "JEE Advanced", desc: "Going for Advanced-level problems" },
    },
    searchHint: "Search, like Gauss or capacitor",
  },
  {
    id: "finance",
    name: "Finance & Investing",
    emoji: "📈",
    blurb: "Stock markets, mutual funds, tax, options",
    levels: {
      1: { label: "New to money", desc: "I haven't invested yet" },
      2: { label: "Investor", desc: "I invest in stocks or mutual funds" },
      3: { label: "Trader", desc: "I analyse companies or trade F&O" },
    },
    searchHint: "Search, like IPO or mutual fund",
  },
  {
    id: "ai",
    name: "AI & Machine Learning",
    emoji: "🤖",
    blurb: "ML basics, deep learning, LLMs, building with AI",
    levels: {
      1: { label: "Curious", desc: "I use AI tools and want to know how they work" },
      2: { label: "Builder", desc: "I build apps on top of models" },
      3: { label: "ML engineer", desc: "I train, tune or serve models" },
    },
    searchHint: "Search, like attention or RAG",
  },
];

export const trackById = (id: TrackId) => TRACKS.find((t) => t.id === id) ?? TRACKS[0];

/** Track → Subject → Topic. JEE Maths and Chemistry become subjects of the jee track (#6). */
export const SUBJECTS: Subject[] = [
  { id: "software", track: "se", name: "Software Engineering", emoji: "💻" },
  { id: "physics", track: "jee", name: "Physics", emoji: "⚛️" },
  { id: "money", track: "finance", name: "Finance", emoji: "📈" },
  { id: "ai", track: "ai", name: "AI & ML", emoji: "🤖" },
];
export const subjectById = (id: SubjectId) => SUBJECTS.find((s) => s.id === id);

export const TOPICS: Topic[] = [
  { id: "fundamentals", track: "se", subject: "software", name: "Programming", emoji: "🧠", blurb: "Concurrency, memory, how code runs" },
  { id: "dsa", track: "se", subject: "software", name: "DSA", emoji: "🧩", blurb: "Data structures and algorithms, from scratch" },
  { id: "backend", track: "se", subject: "software", name: "Backend", emoji: "🔌", blurb: "HTTP, APIs, auth, webhooks" },
  { id: "databases", track: "se", subject: "software", name: "Databases", emoji: "🗄️", blurb: "Indexes, transactions, scaling data" },
  { id: "system-design", track: "se", subject: "software", name: "System Design", emoji: "🏗️", blurb: "Caching, queues, distributed systems" },
  { id: "infrastructure", track: "se", subject: "software", name: "Infrastructure", emoji: "☁️", blurb: "Containers, CI/CD, observability" },
  { id: "practices", track: "se", subject: "software", name: "Eng Practices", emoji: "🛠️", blurb: "Git, testing, code quality" },
  { id: "electrostatics", track: "jee", subject: "physics", name: "Electrostatics", emoji: "⚡", blurb: "Charges, fields, Gauss, capacitors" },
  { id: "current-electricity", track: "jee", subject: "physics", name: "Current Electricity", emoji: "🔋", blurb: "Drift, Ohm, Kirchhoff, bridges" },
  { id: "magnetism", track: "jee", subject: "physics", name: "Magnetism & EMI", emoji: "🧲", blurb: "Lorentz force, Faraday, Lenz" },
  { id: "optics", track: "jee", subject: "physics", name: "Optics", emoji: "🔦", blurb: "Refraction, TIR, lenses" },
  { id: "markets", track: "finance", subject: "money", name: "Stock Markets", emoji: "🏛️", blurb: "Exchanges, IPOs, indices, trading" },
  { id: "stock-analysis", track: "finance", subject: "money", name: "Analysing Stocks", emoji: "🔍", blurb: "Financial statements, ratios, charts" },
  { id: "derivatives", track: "finance", subject: "money", name: "Futures & Options", emoji: "⚖️", blurb: "Futures, options, margins, strategies" },
  { id: "personal-finance", track: "finance", subject: "money", name: "Personal Finance", emoji: "🐷", blurb: "Mutual funds, insurance, retirement" },
  { id: "money-tax", track: "finance", subject: "money", name: "Tax", emoji: "🧾", blurb: "Capital gains, trading income, filing" },
  { id: "fixed-income", track: "finance", subject: "money", name: "Bonds & Commodities", emoji: "🪙", blurb: "Bonds, government securities, gold, currency" },
  { id: "risk-psychology", track: "finance", subject: "money", name: "Risk & Mindset", emoji: "🧭", blurb: "Position sizing, diversification, biases" },
  { id: "ml-math", track: "ai", subject: "ai", name: "Math for ML", emoji: "📐", blurb: "Vectors, gradients, probability" },
  { id: "ml-basics", track: "ai", subject: "ai", name: "Machine Learning", emoji: "📊", blurb: "Regression, trees, overfitting, evaluation" },
  { id: "deep-learning", track: "ai", subject: "ai", name: "Deep Learning", emoji: "🧠", blurb: "Neural nets, backprop, CNNs, training tricks" },
  { id: "llms", track: "ai", subject: "ai", name: "LLMs & Transformers", emoji: "💬", blurb: "Tokens, attention, pretraining, fine-tuning" },
  { id: "ai-engineering", track: "ai", subject: "ai", name: "AI Engineering", emoji: "🛠️", blurb: "Prompting, RAG, agents, evals" },
  { id: "mlops", track: "ai", subject: "ai", name: "MLOps & Serving", emoji: "🚀", blurb: "Deploying, scaling and monitoring models" },
];

export const topicById = (id: string) => TOPICS.find((t) => t.id === id);
export const trackOfTopic = (id: TopicId): TrackId => topicById(id)?.track ?? "se";
export const topicsIn = (track: TrackId) => TOPICS.filter((t) => t.track === track);
/** "Beginner", "JEE Main", … depending on the topic's track */
export const levelLabel = (topic: TopicId, d: Difficulty) => trackById(trackOfTopic(topic)).levels[d].label;

export const PATHS: LearningPath[] = [
  {
    id: "system-design-101",
    name: "System Design 101",
    topic: "system-design",
    description: "From a single server to a distributed system, one step at a time.",
    creatorId: "learnagram",
    postIds: [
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
    creatorId: "learnagram",
    postIds: ["db-index", "n-plus-one", "acid", "isolation-levels", "db-replication", "sharding"],
  },
  {
    id: "api-design",
    name: "Building Good APIs",
    topic: "backend",
    description: "HTTP, REST and the details that make APIs safe to call.",
    creatorId: "learnagram",
    postIds: ["http-basics", "http-status-codes", "rest", "idempotency", "authn-vs-authz", "webhooks", "rate-limiting"],
  },
  {
    id: "jee-electrostatics",
    name: "Electrostatics in 4 posts",
    topic: "electrostatics",
    description: "Coulomb's law to capacitors: the ideas behind most JEE electrostatics questions.",
    creatorId: "learnagram",
    postIds: ["coulombs-law", "electric-field-lines", "gauss-law", "parallel-plate-capacitor"],
  },
  {
    id: "jee-circuits",
    name: "Circuits toolkit",
    topic: "current-electricity",
    description: "Drift velocity, Kirchhoff's rules and the Wheatstone bridge.",
    creatorId: "learnagram",
    postIds: ["drift-velocity", "kirchhoffs-laws", "wheatstone-bridge"],
  },
];
