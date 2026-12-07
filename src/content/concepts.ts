import { JEE_PHYSICS } from "./jee-physics";
import type { Concept } from "./types";

/**
 * Software engineering concepts, then the JEE track (./jee-physics.ts).
 * Every concept follows the PRD card structure: hook → explanation → example → takeaway (+ optional check).
 */
const SOFTWARE: Concept[] = [
  // ───────────────────────── Backend ─────────────────────────
  {
    id: "http-basics",
    title: "HTTP request/response",
    topic: "backend",
    difficulty: 1,
    visual: {
      scene: "http-request",
      steps: [
        "Your app (the client) builds a request: method, path, headers and an optional body.",
        "The request travels over the network to the server.",
        "The server handles it and replies: a status code, headers and a body.",
        "The next request starts from zero. HTTP is stateless, so the token goes with every call.",
      ],
    },
    hook: "What actually happens when your app calls an API?",
    explanation:
      "HTTP is a request/response protocol. The client sends a request made of a method (GET, POST…), a path, headers and an optional body. The server replies with a status code, headers and an optional body. HTTP itself is stateless: each request carries everything the server needs, which is why things like auth tokens and cookies travel in headers on every call.",
    example: {
      kind: "code",
      content: `GET /users/42 HTTP/1.1
Host: api.example.com
Authorization: Bearer eyJhb...

HTTP/1.1 200 OK
Content-Type: application/json

{"id": 42, "name": "Ada"}`,
    },
    takeaway: "Every API call is a self-contained message: method + path + headers + body in, status + headers + body out.",
    question: {
      prompt: "Why does an auth token get sent on every request?",
      options: ["Browsers require it", "HTTP is stateless", "Tokens expire after one use", "It makes requests faster"],
      answer: 1,
      why: "The server doesn't remember previous requests, so each request must prove who you are.",
    },
    deeper:
      "Statelessness is what lets you put many identical servers behind a load balancer: any server can handle any request. 'Sessions' are built on top of HTTP by sending an identifier (cookie or token) each time and looking up state in a shared store.",
    related: ["http-status-codes", "rest", "load-balancing"],
  },
  {
    id: "http-status-codes",
    title: "HTTP status codes",
    topic: "backend",
    difficulty: 1,
    hook: "401 or 403? 400 or 422? Does the number really matter?",
    explanation:
      "Status codes tell clients what happened without parsing the body. 2xx = success, 3xx = redirect, 4xx = the client did something wrong, 5xx = the server failed. The class matters most: clients, proxies and retry logic make decisions on it. Retrying a 4xx usually won't help; retrying a 5xx or 429 often will.",
    example: {
      kind: "text",
      content: `200 OK            → here's your data
201 Created       → new resource made
400 Bad Request   → malformed input
401 Unauthorized  → who are you? (not logged in)
403 Forbidden     → I know you, but no
404 Not Found
429 Too Many Requests → slow down
500 / 503         → server problem, maybe retry`,
    },
    takeaway: "4xx means 'fix your request', 5xx means 'our fault' — and retry logic depends on that difference.",
    question: {
      prompt: "A logged-in user tries to delete someone else's post. Best status?",
      options: ["401", "403", "404", "500"],
      answer: 1,
      why: "They're authenticated (so not 401) but not allowed. Some APIs return 404 to avoid revealing the resource exists.",
    },
    related: ["http-basics", "authn-vs-authz", "rate-limiting"],
  },
  {
    id: "rest",
    title: "REST",
    topic: "backend",
    difficulty: 1,
    hook: "What makes an API 'RESTful' — beyond using JSON?",
    explanation:
      "REST models your system as resources identified by URLs, manipulated with standard HTTP methods. GET reads, POST creates, PUT replaces, PATCH partially updates, DELETE removes. URLs are nouns, methods are verbs. Because it reuses HTTP semantics, caches, proxies and clients already know how to treat each call — GET is safe to cache and retry, POST is not.",
    example: {
      kind: "code",
      content: `GET    /orders          list orders
POST   /orders          create order
GET    /orders/17       read order 17
PATCH  /orders/17       update some fields
DELETE /orders/17       delete it

✗ POST /createOrder   (verb in URL)`,
    },
    takeaway: "Put nouns in URLs and let HTTP methods be the verbs.",
    question: {
      prompt: "Which method should partially update a resource?",
      options: ["GET", "PUT", "PATCH", "POST"],
      answer: 2,
      why: "PATCH applies a partial change. PUT replaces the whole resource.",
    },
    related: ["idempotency", "http-status-codes"],
  },
  {
    id: "idempotency",
    title: "Idempotency",
    topic: "backend",
    difficulty: 2,
    hook: "The network timed out after you clicked 'Pay'. Is it safe to retry?",
    explanation:
      "An operation is idempotent when doing it many times has the same effect as doing it once. GET, PUT and DELETE are idempotent by design; POST usually isn't. Since networks fail and clients retry, non-idempotent endpoints like payments use an idempotency key: the client sends a unique ID, and the server stores the result for that ID, returning it again instead of charging twice.",
    example: {
      kind: "code",
      content: `POST /payments
Idempotency-Key: 7f3c-91ab-...
{"amount": 4999, "currency": "usd"}

# retry with same key →
# server returns the original result,
# no second charge`,
    },
    takeaway: "If a client might retry it, make it idempotent — or require an idempotency key.",
    question: {
      prompt: "Which of these is NOT naturally idempotent?",
      options: ["PUT /users/1 {name: 'Ada'}", "DELETE /users/1", "POST /users/1/balance/add {amount: 10}", "GET /users/1"],
      answer: 2,
      why: "Adding 10 twice gives a different result than adding it once.",
    },
    deeper:
      "Implementing keys: store (key → status, response) in a table with a unique constraint. On a request, insert the key first; if it already exists, return the saved response (or 409 if still in progress). Expire keys after ~24h. Message consumers need the same idea, because most queues deliver 'at least once'.",
    related: ["rest", "message-queues", "webhooks"],
  },
  {
    id: "authn-vs-authz",
    title: "Authentication vs authorization",
    topic: "backend",
    difficulty: 1,
    hook: "Logging in and having permission are two different checks. Why?",
    explanation:
      "Authentication (authn) answers 'who are you?' — passwords, OAuth, tokens. Authorization (authz) answers 'what are you allowed to do?' — roles, ownership, policies. Authn happens once per session; authz must happen on every action, on the server. A classic bug is checking that a user is logged in but not that the record they're editing belongs to them.",
    example: {
      kind: "code",
      content: `// authn ✓  authz ✗  (bug!)
app.delete("/posts/:id", requireLogin, async (req) => {
  await db.posts.delete(req.params.id);
});

// authz added
if (post.authorId !== req.user.id) return res.status(403);`,
    },
    takeaway: "Authentication proves identity; authorization must be checked on every request, server-side.",
    question: {
      prompt: "A role-based permission check is an example of…",
      options: ["Authentication", "Authorization", "Encryption", "Hashing"],
      answer: 1,
      why: "Roles decide what an already-identified user can do.",
    },
    related: ["http-status-codes", "http-basics"],
  },
  {
    id: "webhooks",
    title: "Webhooks",
    topic: "backend",
    difficulty: 2,
    hook: "How does Stripe tell your server a payment succeeded — without you asking?",
    explanation:
      "A webhook is a reverse API call: when something happens in another system, it sends an HTTP POST to a URL you registered. It replaces polling. Because delivery can fail, providers retry — so you will get duplicates and out-of-order events. Good handlers verify the signature, respond 2xx fast, process asynchronously, and are idempotent by event ID.",
    example: {
      kind: "code",
      content: `POST /webhooks/stripe
Stripe-Signature: t=...,v1=...

{"id": "evt_123", "type": "payment.succeeded", ...}

1. verify signature
2. if seen(evt_123) → return 200
3. enqueue job, return 200`,
    },
    takeaway: "Treat webhooks as untrusted, duplicated and unordered: verify, dedupe, ack fast.",
    related: ["idempotency", "message-queues"],
  },

  // ───────────────────────── Databases ─────────────────────────
  {
    id: "db-index",
    title: "Database indexes",
    topic: "databases",
    difficulty: 1,
    visual: {
      scene: "db-index",
      steps: [
        "Find the user with email ada@… among a million rows.",
        "Without an index, the database checks every row, one by one.",
        "With an index it walks a sorted tree: a few hops instead of a million rows.",
        "The cost: every insert and update must also update the index.",
      ],
    },
    hook: "Why can a simple query get slower as your table grows?",
    explanation:
      "Without an index, finding rows means scanning the whole table — fine at 1,000 rows, painful at 10 million. An index (usually a B-tree) keeps a sorted copy of one or more columns with pointers to rows, turning a full scan into a quick lookup. The trade-off: every insert and update must also update the index, and indexes take storage.",
    example: {
      kind: "code",
      content: `SELECT * FROM users WHERE email = 'ada@x.com';
-- Seq Scan on users  (10M rows)  ~2s

CREATE INDEX idx_users_email ON users(email);
-- Index Scan using idx_users_email  ~1ms`,
    },
    takeaway: "Indexes trade slower writes and extra storage for much faster reads.",
    question: {
      prompt: "You have an index on (country, city). Which query can NOT use it efficiently?",
      options: ["WHERE country = 'IN'", "WHERE country = 'IN' AND city = 'Pune'", "WHERE city = 'Pune'", "ORDER BY country, city"],
      answer: 2,
      why: "Composite indexes are sorted by the leftmost column first. Filtering only on city skips that prefix.",
    },
    deeper:
      "Use EXPLAIN (ANALYZE) to see whether a query uses an index. Indexes help most on selective columns. Composite index column order matters: put equality filters first, then range/sort columns.",
    related: ["n-plus-one", "sharding"],
  },
  {
    id: "n-plus-one",
    title: "The N+1 query problem",
    topic: "databases",
    difficulty: 2,
    hook: "Your page makes 101 database queries to show 100 posts. How?",
    explanation:
      "N+1 happens when you load a list (1 query), then loop over it and fetch related data for each item (N queries). It's common with ORMs that lazy-load relations. Each query is fast alone, but round-trips add up. The fix is to fetch related data in bulk: a JOIN, or a single 'WHERE id IN (...)' query, which ORMs call eager loading.",
    example: {
      kind: "code",
      content: `posts = Post.all()            # 1 query
for p in posts:
    print(p.author.name)        # +1 query each → N

# fix: eager load
posts = Post.all().prefetch_related("author")  # 2 queries`,
    },
    takeaway: "Queries inside a loop are a smell — batch them into one.",
    related: ["db-index"],
  },
  {
    id: "acid",
    title: "ACID transactions",
    topic: "databases",
    difficulty: 1,
    hook: "Money left account A but never arrived in account B. What went wrong?",
    explanation:
      "A transaction groups operations so they behave as one unit. ACID describes its guarantees. Atomicity: all or nothing. Consistency: constraints hold before and after. Isolation: concurrent transactions don't see each other's half-done work. Durability: once committed, it survives a crash. A transfer wrapped in a transaction can't debit A without crediting B.",
    example: {
      kind: "code",
      content: `BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 'A';
UPDATE accounts SET balance = balance + 100 WHERE id = 'B';
COMMIT;  -- both happen, or neither`,
    },
    takeaway: "Wrap multi-step changes that must succeed together in a transaction.",
    question: {
      prompt: "Which ACID property guarantees 'all or nothing'?",
      options: ["Atomicity", "Consistency", "Isolation", "Durability"],
      answer: 0,
      why: "Atomicity means a failed transaction leaves no partial changes.",
    },
    related: ["isolation-levels"],
  },
  {
    id: "isolation-levels",
    title: "Isolation levels",
    topic: "databases",
    difficulty: 3,
    hook: "Two requests read the same stock count and both sell the last item. Isn't that what transactions prevent?",
    explanation:
      "Not by default. Databases offer isolation levels that trade correctness for concurrency. Read Committed (the default in Postgres) only hides uncommitted data, so two transactions can both read stock = 1 and both decrement it. Repeatable Read and Serializable prevent more anomalies but may abort transactions you must retry. Alternatively, lock the row explicitly or use an atomic conditional update.",
    example: {
      kind: "code",
      content: `-- race-free without changing isolation level:
UPDATE products
SET stock = stock - 1
WHERE id = 7 AND stock > 0;
-- check rows affected: 0 → sold out

-- or: SELECT ... FOR UPDATE to lock the row`,
    },
    takeaway: "Default isolation won't stop read-then-write races — use atomic updates, row locks, or stricter isolation.",
    question: {
      prompt: "What's a cost of SERIALIZABLE isolation?",
      options: ["Data can be lost", "Transactions may fail and need retrying", "Indexes stop working", "Reads see uncommitted data"],
      answer: 1,
      why: "The database aborts transactions that would break serial order; your code must retry them.",
    },
    related: ["acid", "idempotency"],
  },
  {
    id: "db-replication",
    title: "Database replication",
    topic: "databases",
    difficulty: 2,
    hook: "You just updated your profile, refreshed, and the old name is back. Why?",
    explanation:
      "Replication copies data from a primary database to one or more replicas. Writes go to the primary; reads can be spread across replicas to scale and survive failures. Most setups replicate asynchronously, so replicas lag by milliseconds to seconds. If your read hits a lagging replica right after a write, you see stale data. That's replication lag.",
    example: {
      kind: "text",
      content: `write → [Primary] ──async──▶ [Replica 1]
                         └────▶ [Replica 2]
read  ← any replica (may be slightly behind)

Fix for 'read your own writes':
read from primary for a few seconds after a user writes`,
    },
    takeaway: "Replicas scale reads and add redundancy, but async replicas can serve stale data.",
    question: {
      prompt: "Adding read replicas mainly helps with…",
      options: ["Write throughput", "Read throughput and availability", "Smaller storage", "Stronger consistency"],
      answer: 1,
      why: "All writes still go to the primary; replicas add read capacity and failover options.",
    },
    related: ["sharding", "cap-theorem"],
  },
  {
    id: "sharding",
    title: "Sharding",
    topic: "databases",
    difficulty: 3,
    hook: "What do you do when a single database can't handle your writes anymore?",
    explanation:
      "Sharding splits data across multiple databases, each holding a subset of rows chosen by a shard key (e.g. user_id). Each shard handles its own writes, so capacity grows with the number of shards. The cost is complexity: queries across shards are slow, cross-shard transactions are hard, and a bad shard key creates 'hot' shards. Treat it as a last resort after indexes, caching and replicas.",
    example: {
      kind: "text",
      content: `shard = hash(user_id) % 4

user 101 → shard 1
user 202 → shard 2

✓ 'get orders for user 101' → one shard
✗ 'top 10 products globally' → ask all shards`,
    },
    takeaway: "Shard to scale writes, but choose the shard key around your most common query.",
    related: ["db-replication", "horizontal-scaling"],
  },

  // ───────────────────────── System Design ─────────────────────────
  {
    id: "horizontal-scaling",
    title: "Vertical vs horizontal scaling",
    topic: "system-design",
    difficulty: 1,
    hook: "Bigger server or more servers?",
    explanation:
      "Vertical scaling means a bigger machine: more CPU, RAM, faster disk. It's simple, but it has a ceiling and a single point of failure. Horizontal scaling means adding more machines behind a load balancer. It scales further and survives failures, but your app must be stateless, keeping sessions and files in shared stores so any instance can serve any request.",
    example: {
      kind: "text",
      content: `Vertical:   [ 1 × 64-core server ]

Horizontal: [LB] → [app] [app] [app] [app]
                        ↓
               shared DB / cache / storage`,
    },
    takeaway: "Horizontal scaling needs stateless app servers; push state into shared services.",
    related: ["load-balancing", "http-basics"],
  },
  {
    id: "load-balancing",
    title: "Load balancing",
    topic: "system-design",
    difficulty: 1,
    visual: {
      scene: "load-balancer",
      steps: [
        "Users talk to one address: the load balancer. Several servers sit behind it.",
        "Each request is forwarded to one of the servers.",
        "The next requests go to other servers, so the work is spread out.",
        "A server fails its health check? It's skipped until it recovers.",
      ],
    },
    hook: "How do millions of requests get split across hundreds of servers?",
    explanation:
      "A load balancer sits in front of your servers and distributes incoming requests. Common strategies are round robin, least connections, and hashing (so the same user hits the same server). It also runs health checks and stops sending traffic to unhealthy instances, which is how deploys and crashes happen without downtime.",
    example: {
      kind: "text",
      content: `          ┌─▶ app-1  ✓
client ─▶ LB ─▶ app-2  ✓
          └─▶ app-3  ✗ (failed health check → skipped)`,
    },
    takeaway: "Load balancers spread traffic and route around failed servers.",
    question: {
      prompt: "What does a health check let the load balancer do?",
      options: ["Encrypt traffic", "Stop routing to failing instances", "Cache responses", "Compress payloads"],
      answer: 1,
      why: "Unhealthy instances are removed from rotation until they recover.",
    },
    related: ["horizontal-scaling", "caching"],
  },
  {
    id: "caching",
    title: "Caching",
    topic: "system-design",
    difficulty: 1,
    visual: {
      scene: "cache-aside",
      steps: [
        "Your app needs user 42. It asks the fast cache first.",
        "Cache miss: it isn't there yet.",
        "So the app reads it from the slower database.",
        "Then it stores a copy in the cache, with an expiry time (TTL).",
        "Next time it's a cache hit, served from memory, about 50× faster.",
      ],
    },
    hook: "Why ask the database the same question 10,000 times a second?",
    explanation:
      "A cache stores the results of expensive work in fast storage, usually memory (e.g. Redis), so repeated requests skip the slow path. The most common pattern is cache-aside: check the cache, on a miss read from the database and store the result with a TTL. Caching works best for data that is read far more often than it changes.",
    example: {
      kind: "code",
      content: `def get_user(id):
    user = redis.get(f"user:{id}")
    if user: return user          # hit  ~0.5ms
    user = db.query(id)           # miss ~20ms
    redis.set(f"user:{id}", user, ex=300)
    return user`,
    },
    takeaway: "Cache data that is read often and changes rarely, and always give it an expiry.",
    question: {
      prompt: "In cache-aside, who populates the cache?",
      options: ["The database automatically", "The application on a cache miss", "The CDN", "A nightly batch job only"],
      answer: 1,
      why: "The app checks the cache, and on a miss loads from the DB and writes the cache itself.",
    },
    related: ["cache-invalidation", "load-balancing"],
  },
  {
    id: "cache-invalidation",
    title: "Cache invalidation",
    topic: "system-design",
    difficulty: 2,
    hook: "'There are only two hard things in CS…' — why is cache invalidation one of them?",
    explanation:
      "Once data is cached, you have two copies that can disagree. Options: rely on a TTL (simple, but stale until it expires), delete the cache key when you write (common), or update the cache on write. Races make it tricky: a slow reader can put old data back into the cache right after you deleted it. Short TTLs act as a safety net.",
    example: {
      kind: "code",
      content: `def update_user(id, data):
    db.update(id, data)
    redis.delete(f"user:{id}")   # next read refills

# delete after the DB write, not before,
# and keep a TTL as a backstop`,
    },
    takeaway: "Invalidate on write and keep a TTL — never rely on just one.",
    related: ["caching"],
  },
  {
    id: "message-queues",
    title: "Message queues",
    topic: "system-design",
    difficulty: 2,
    visual: {
      scene: "message-queue",
      steps: [
        "Checkout drops jobs into a queue and answers the user right away.",
        "Workers take jobs from the queue when they're ready, at their own pace.",
        "A worker crashes? The job stays in the queue and is retried later.",
        "A traffic spike? The queue absorbs it, and nothing is lost.",
      ],
    },
    hook: "Why make the user wait for a welcome email to send?",
    explanation:
      "A message queue (SQS, RabbitMQ, Kafka) lets one service hand off work to another asynchronously. The producer enqueues a message and returns immediately; workers consume it later. This absorbs traffic spikes, isolates failures (a slow email provider doesn't slow signups), and lets you scale workers independently. Most queues deliver at least once, so consumers must handle duplicates.",
    example: {
      kind: "text",
      content: `signup API ──▶ [queue: send_email] ──▶ email worker
   ↑ returns in 50ms           ↑ processes when it can,
                                 retries on failure`,
    },
    takeaway: "Queues decouple slow or flaky work from the request path — and consumers must be idempotent.",
    question: {
      prompt: "Most queues guarantee 'at-least-once' delivery. What must consumers handle?",
      options: ["Encryption", "Duplicate messages", "SQL injection", "Schema migrations"],
      answer: 1,
      why: "A message can be redelivered if an ack is lost, so processing must be safe to repeat.",
    },
    related: ["idempotency", "webhooks", "rate-limiting"],
  },
  {
    id: "rate-limiting",
    title: "Rate limiting",
    topic: "system-design",
    difficulty: 2,
    visual: {
      scene: "rate-limiter",
      steps: [
        "Each request spends a token from the bucket.",
        "Out of tokens? The next request gets 429 Too Many Requests.",
        "Tokens refill at a steady rate, for example one per second.",
        "Requests flow again. Bursts are capped, steady traffic is fine.",
      ],
    },
    hook: "One client sends 50,000 requests a minute. How do you protect everyone else?",
    explanation:
      "Rate limiting caps how many requests a client (by API key, user or IP) can make in a time window. The token bucket is the classic algorithm: each client has a bucket that refills at a steady rate, each request takes a token, and an empty bucket means rejection with 429. It allows short bursts but enforces an average rate. In distributed systems the counters usually live in Redis.",
    example: {
      kind: "text",
      content: `bucket: capacity 10, refill 1 token/sec

t=0   10 requests → all OK (burst)
t=0   11th        → 429 Too Many Requests
t=5   5 tokens back → 5 more allowed

Response header: Retry-After: 1`,
    },
    takeaway: "Rate limits protect shared capacity; token buckets allow bursts but cap the average.",
    related: ["http-status-codes", "circuit-breaker"],
  },
  {
    id: "cap-theorem",
    title: "CAP theorem",
    topic: "system-design",
    difficulty: 3,
    hook: "When the network between two data centers breaks, what should your database do?",
    explanation:
      "CAP says that during a network partition (P), a distributed system must choose between Consistency (every read sees the latest write) and Availability (every request gets a response). You can't have both while nodes can't talk. CP systems refuse some requests to stay correct; AP systems keep answering but may return stale data. When there's no partition, the real trade-off is usually latency vs consistency.",
    example: {
      kind: "text",
      content: `Partition between DC-A and DC-B:

CP (e.g. a bank ledger) → reject writes on one side
AP (e.g. shopping cart) → accept on both sides,
                          reconcile later`,
    },
    takeaway: "Partitions are inevitable, so the real choice is consistency vs availability while they last.",
    question: {
      prompt: "During a partition, an AP system will…",
      options: ["Reject all requests", "Keep serving, possibly stale data", "Guarantee linearizable reads", "Shut down a data center"],
      answer: 1,
      why: "AP chooses availability and resolves conflicts once the partition heals.",
    },
    related: ["db-replication", "sharding"],
  },
  {
    id: "circuit-breaker",
    title: "Circuit breakers",
    topic: "system-design",
    difficulty: 3,
    hook: "A downstream service is dying. Why do your retries make it worse?",
    explanation:
      "When a dependency is failing, callers that keep retrying pile on more load and tie up their own threads waiting on timeouts. That's how one failure spreads across services. A circuit breaker tracks failures. Past a threshold it 'opens' and fails fast without calling the dependency. After a cooldown it lets a few test requests through (half-open), and closes again if they succeed.",
    example: {
      kind: "text",
      content: `CLOSED ──(5 failures in 10s)──▶ OPEN
   ▲                              │ fail fast,
   │                              │ return fallback
   └──(test call OK)── HALF-OPEN ◀┘ after 30s`,
    },
    takeaway: "Fail fast when a dependency is down, so one outage doesn't take down every caller.",
    related: ["rate-limiting", "message-queues"],
  },

  // ───────────────────────── Fundamentals ─────────────────────────
  {
    id: "process-vs-thread",
    title: "Processes vs threads",
    topic: "fundamentals",
    difficulty: 1,
    hook: "Chrome runs each tab as a separate process. Why not just use threads?",
    explanation:
      "A process is a running program with its own isolated memory. Threads live inside a process and share its memory. Threads are cheaper to create and communicate through shared memory, but a bug in one thread can corrupt or crash the whole process. Processes are heavier and talk through IPC, but they're isolated, so one crashing tab doesn't take down the browser.",
    example: {
      kind: "text",
      content: `Process A          Process B
┌───────────────┐  ┌───────────┐
│ memory (own)  │  │ memory    │
│ T1  T2  T3    │  │ T1        │
│ (share memory)│  │           │
└───────────────┘  └───────────┘`,
    },
    takeaway: "Threads share memory, which is fast but risky; processes are isolated, which is safe but heavier.",
    question: {
      prompt: "What do threads in the same process share?",
      options: ["Nothing", "Heap memory", "Their own separate address spaces", "Only the CPU"],
      answer: 1,
      why: "Threads share the process's heap; each thread has its own stack.",
    },
    related: ["race-condition"],
  },
  {
    id: "race-condition",
    title: "Race conditions",
    topic: "fundamentals",
    difficulty: 2,
    hook: "Two threads each add 1 to a counter 1,000 times. Why isn't the result 2,000?",
    explanation:
      "count += 1 isn't a single step. It's read, add, then write. If two threads read the same value before either writes, one update is lost. A race condition is any bug where the result depends on the timing of concurrent operations. Fixes include locks (mutexes) around the critical section, atomic operations, or avoiding shared mutable state altogether.",
    example: {
      kind: "code",
      content: `Thread A: read count (5)
Thread B: read count (5)
Thread A: write 6
Thread B: write 6     ← one increment lost

# fix
with lock:
    count += 1`,
    },
    takeaway: "Read-modify-write on shared data needs a lock or an atomic operation.",
    related: ["process-vs-thread", "isolation-levels"],
  },
  {
    id: "big-o",
    title: "Big-O notation",
    topic: "fundamentals",
    difficulty: 1,
    hook: "Your code is fast on 100 items and freezes on 100,000. Big-O predicts that.",
    explanation:
      "Big-O describes how an algorithm's work grows as input size n grows, ignoring constants. O(1) stays flat, O(log n) barely grows, O(n) grows linearly, O(n log n) is typical good sorting, and O(n²) explodes, usually because of a loop inside a loop. It's about scaling, not exact speed.",
    example: {
      kind: "code",
      content: `# O(n²): 100k items → 10 billion comparisons
for a in items:
    for b in items:
        if a == b: ...

# O(n): use a set
seen = set()
for a in items:
    if a in seen: ...   # O(1) lookup
    seen.add(a)`,
    },
    takeaway: "Nested loops over the same data are the usual O(n²) culprit; hash sets often make them O(n).",
    question: {
      prompt: "Binary search on a sorted array is…",
      options: ["O(1)", "O(log n)", "O(n)", "O(n²)"],
      answer: 1,
      why: "Each step halves the search space.",
    },
    related: ["hash-map"],
  },
  {
    id: "hash-map",
    title: "Hash maps",
    topic: "fundamentals",
    difficulty: 1,
    hook: "How can a dictionary find one key among millions in constant time?",
    explanation:
      "A hash map runs each key through a hash function to get an index into an array of buckets. Lookup, insert and delete jump straight to that bucket, which is O(1) on average. Different keys can land in the same bucket (a collision), handled with small lists or probing. When the map fills up, it resizes and rehashes everything, which is why some inserts are occasionally slow.",
    example: {
      kind: "text",
      content: `hash("alice") % 8 = 3   → buckets[3]
hash("bob")   % 8 = 6   → buckets[6]
hash("carol") % 8 = 3   → collision, chained in buckets[3]`,
    },
    takeaway: "Hash maps give average O(1) lookups by turning keys into array indexes.",
    related: ["big-o", "caching"],
  },

  // ───────────────────────── Infrastructure ─────────────────────────
  {
    id: "containers",
    title: "Containers (Docker)",
    topic: "infrastructure",
    difficulty: 1,
    hook: "'Works on my machine.' How do containers end that sentence?",
    explanation:
      "A container packages your app with its runtime, libraries and config into an image that runs the same everywhere. Unlike a virtual machine, it doesn't include a full OS. It shares the host's kernel and uses OS features to isolate processes, files and network. That makes containers start in milliseconds and pack densely on servers.",
    example: {
      kind: "code",
      content: `FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
CMD ["node", "server.js"]

$ docker build -t myapp . && docker run -p 3000:3000 myapp`,
    },
    takeaway: "Containers ship the app and its environment together, sharing the host kernel instead of a full OS.",
    question: {
      prompt: "The key difference between a container and a VM?",
      options: ["Containers can't use networking", "Containers share the host kernel", "VMs start faster", "Containers need a hypervisor"],
      answer: 1,
      why: "VMs virtualize hardware and run their own OS; containers isolate processes on a shared kernel.",
    },
    related: ["ci-cd"],
  },
  {
    id: "ci-cd",
    title: "CI/CD",
    topic: "infrastructure",
    difficulty: 1,
    hook: "How do teams deploy dozens of times a day without breaking things?",
    explanation:
      "Continuous Integration: every push is automatically built and tested, so problems surface within minutes rather than at release time. Continuous Delivery/Deployment: changes that pass the pipeline are automatically packaged and released, either one click away or straight to production. Small, frequent, automated releases are less risky than big, rare, manual ones.",
    example: {
      kind: "text",
      content: `git push
  → install deps
  → lint + unit tests
  → build image
  → deploy to staging → smoke tests
  → deploy to production (gradual rollout)`,
    },
    takeaway: "Automate build, test and deploy so shipping small changes is routine and low-risk.",
    related: ["containers", "testing-pyramid", "observability"],
  },
  {
    id: "observability",
    title: "Logs, metrics and traces",
    topic: "infrastructure",
    difficulty: 2,
    hook: "Production is slow. Where do you even start looking?",
    explanation:
      "Observability is being able to ask questions about your system from its outputs. Metrics are cheap numbers over time (latency, error rate) that tell you something is wrong. Traces follow one request across services and show where the time went. Logs are detailed events that explain why. Use them in that order: metric alert → trace → logs.",
    example: {
      kind: "text",
      content: `Metric:  p99 latency 200ms → 2s   (what)
Trace:   checkout → payments → 1.8s in fraud-check (where)
Log:     fraud-check: "timeout calling vendor API" (why)`,
    },
    takeaway: "Metrics tell you something's wrong, traces tell you where, logs tell you why.",
    related: ["ci-cd", "circuit-breaker"],
  },

  // ───────────────────────── Practices ─────────────────────────
  {
    id: "merge-vs-rebase",
    title: "Git merge vs rebase",
    topic: "practices",
    difficulty: 2,
    hook: "Same result, different history. When should you rebase?",
    explanation:
      "Merge combines branches with a merge commit, preserving exactly what happened. Rebase replays your commits on top of another branch, rewriting them into a straight line. Rebasing gives cleaner history but changes commit hashes. The rule: rebase your own local or unshared branches freely; never rebase commits others have already pulled.",
    example: {
      kind: "code",
      content: `# update your feature branch with main
git fetch origin
git rebase origin/main    # linear history

# vs
git merge origin/main     # adds a merge commit`,
    },
    takeaway: "Rebase private branches for clean history; merge shared ones to avoid rewriting others' work.",
    related: ["ci-cd"],
  },
  {
    id: "testing-pyramid",
    title: "The testing pyramid",
    topic: "practices",
    difficulty: 1,
    hook: "Why not test everything end-to-end, just like a real user?",
    explanation:
      "End-to-end tests are realistic but slow, flaky and hard to debug. The testing pyramid suggests many fast unit tests at the bottom, fewer integration tests in the middle (real DB, real HTTP), and a handful of end-to-end tests at the top for critical flows. This gives fast feedback while still catching wiring problems.",
    example: {
      kind: "text",
      content: `        /\\        E2E: few — login, checkout
       /  \\
      /----\\      Integration: some — API + DB
     /      \\
    /--------\\    Unit: many — pure logic, ms each`,
    },
    takeaway: "Lots of fast unit tests, fewer integration tests, very few E2E tests.",
    question: {
      prompt: "Which test type should be the most numerous?",
      options: ["End-to-end", "Manual QA", "Integration", "Unit"],
      answer: 3,
      why: "Unit tests are fast and precise, so you can afford many.",
    },
    related: ["ci-cd"],
  },
];

export const CONCEPTS: Concept[] = [...SOFTWARE, ...JEE_PHYSICS];

export const conceptById = (id: string) => CONCEPTS.find((c) => c.id === id);
