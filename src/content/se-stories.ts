import type { OfficialEntry } from "./catalog";

/**
 * Software engineering stories: real incidents, case studies, spot-the-bug and X vs Y posts.
 * Incidents and case studies retell public write-ups in our own words and link them (`source`);
 * check every fact against the source before publishing, and bump `version` when fixing one.
 */
export const SE_STORIES: OfficialEntry[] = [
  // ───────────────────────── incidents ─────────────────────────
  {
    id: "incident-cloudflare-regex-2019",
    format: "incident",
    title: "Cloudflare's regex outage",
    topic: "infrastructure",
    difficulty: 2,
    hook: "One regular expression took down Cloudflare worldwide for 27 minutes. How?",
    explanation:
      "On 2 July 2019 Cloudflare pushed a new firewall (WAF) rule to every server at once. Its regular expression backtracked so badly that it pinned every CPU core handling web traffic, and sites behind Cloudflare returned errors until the WAF was switched off globally.",
    incident: {
      company: "Cloudflare",
      when: "July 2019",
      timeline: [
        { time: "13:42 UTC", event: "A new WAF rule deploys automatically to every server worldwide." },
        { time: "minutes later", event: "CPU hits 100% on every core serving HTTP traffic. Sites start returning 502s." },
        { time: "14:07", event: "Engineers use a global kill switch to turn the WAF managed rules off." },
        { time: "14:09", event: "Traffic and CPU are back to normal: 27 minutes after the deploy." },
      ],
      rootCause:
        "The rule contained .*(?:.*=.*). With a backtracking regex engine, nested \"match anything\" patterns try a huge number of ways to match, so CPU grows much faster than the input. A safeguard that limited regex CPU had been removed by mistake weeks earlier, and WAF rules skipped the usual staged rollout so they could ship fast.",
      fix: "Turn the WAF off everywhere, revert the rule, then turn it back on. Afterwards: put the CPU protection back, check every rule for backtracking, roll out rules in stages, and move to a regex engine with run-time guarantees (re2 or Rust's).",
      lessons: [
        "Anything that ships to every server at once needs a staged rollout, even \"just config\".",
        "Use regex engines that guarantee linear time for untrusted or critical paths.",
        "Test performance, not only correctness: their tests passed.",
        "Have a kill switch, and practise using it.",
      ],
      source: { title: "Cloudflare: Details of the Cloudflare outage on July 2, 2019", url: "https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/" },
    },
    takeaway: "Config is code: roll it out in stages, and make sure one bad rule can't use all your CPU.",
    question: {
      prompt: "What single change would most have limited the blast radius?",
      options: ["A faster rollback", "Staged rollout of rule changes", "More unit tests for the rule", "Bigger servers"],
      answer: 1,
      why: "A staged rollout would have hit a small slice of servers first, so the CPU spike would have been caught before it reached the whole network.",
    },
    related: ["ci-cd", "observability"],
  },
  {
    id: "incident-gitlab-database-2017",
    format: "incident",
    title: "GitLab deletes its production database",
    topic: "databases",
    difficulty: 2,
    hook: "An engineer wiped the wrong database server. Then every backup turned out to be broken.",
    explanation:
      "On 31 January 2017, while fixing replication late at night, a GitLab engineer ran a delete command on the primary database instead of the secondary. About 300 GB was gone in seconds. None of the backups worked as expected, and GitLab.com was down for about 18 hours. About six hours of data was lost.",
    incident: {
      company: "GitLab",
      when: "January 2017",
      timeline: [
        { time: "~19:00 UTC", event: "Database load spikes, likely from spammers." },
        { time: "~23:00", event: "The secondary falls too far behind to replicate. Engineers wipe it to resync it." },
        { time: "~23:30", event: "An engineer runs the wipe on the primary instead of the secondary. About 300 GB is deleted before they stop it." },
        { time: "next ~18 h", event: "No working backup is found except a 6-hour-old snapshot. Copying it on slow disks takes about 18 hours." },
      ],
      rootCause:
        "A human mistake on the wrong host, but the outage came from the backups. The nightly dumps used a tool version that didn't match the database (9.2 vs 9.6) and had been failing silently, because the failure emails were being rejected. Disk snapshots weren't enabled for the database servers. What saved them was a snapshot someone had taken by hand six hours earlier for staging.",
      fix: "Restore from that 6-hour-old snapshot. At least 5,000 projects, 5,000 comments and roughly 700 new users were lost; Git repositories and wikis were not. Afterwards: hourly snapshots, point-in-time recovery, monitoring on backups, automated restore tests, and an owner for data durability.",
      lessons: [
        "A backup you have never restored is not a backup.",
        "Alert when a backup fails, and when it hasn't succeeded recently.",
        "Make it obvious which server a terminal is connected to; slow down destructive commands.",
        "Replication protects against servers dying, not against deleting data: it copies the delete.",
      ],
      source: { title: "GitLab: Postmortem of database outage of January 31", url: "https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/" },
    },
    takeaway: "Test your restores regularly: backups are only real once you've restored from them.",
    question: {
      prompt: "Why didn't the secondary replica save the data?",
      options: [
        "It was also being wiped to resync it",
        "Replicas only store indexes",
        "It was in another region",
        "Replication was encrypted",
      ],
      answer: 0,
      why: "The secondary had just been wiped to restart replication. And even a healthy replica copies deletes, so it isn't a backup.",
    },
    related: ["db-replication", "acid"],
  },
  {
    id: "incident-aws-s3-2017",
    format: "incident",
    title: "The typo that took down S3",
    topic: "infrastructure",
    difficulty: 2,
    hook: "One mistyped input in a routine command took Amazon S3 offline for hours.",
    explanation:
      "On 28 February 2017 an engineer debugging S3's billing system ran a playbook command to remove a few servers. One input was wrong, so it removed far more, including servers for two core S3 subsystems. Both needed a full restart, which hadn't been done in years and took hours. Much of the internet that depended on S3 in us-east-1 broke with it.",
    incident: {
      company: "Amazon Web Services",
      when: "February 2017",
      timeline: [
        { time: "9:37 PST", event: "A command to remove a small number of servers is run with one wrong input." },
        { time: "9:37+", event: "Too much capacity is removed from the index and placement subsystems. S3 in us-east-1 stops serving requests." },
        { time: "until 11:37", event: "AWS's own status page can't be updated: it depended on S3. Updates go out on Twitter." },
        { time: "13:54", event: "Both subsystems have fully restarted and S3 is back." },
      ],
      rootCause:
        "The tool let one command remove more capacity than the system could survive, all at once. The subsystems had grown so much since their last full restart that restarting and running their safety checks took far longer than expected.",
      fix: "Wait for the restart to finish. Afterwards, AWS changed the tool to remove capacity slowly and refuse to go below a subsystem's minimum, audited other tools for the same risk, split the index subsystem into smaller cells, and made the status dashboard run across multiple regions.",
      lessons: [
        "Tools should refuse dangerous inputs, not trust the operator.",
        "Practise full restarts; recovery paths you never run get slow and break.",
        "Your status page must not depend on the thing it reports on.",
        "Smaller cells limit how much one mistake can take down.",
      ],
      source: { title: "AWS: Summary of the Amazon S3 Service Disruption in the Northern Virginia (US-EAST-1) Region", url: "https://aws.amazon.com/message/41926/" },
    },
    takeaway: "Build guardrails into operational tools: rate limits and minimum capacity checks beat careful typing.",
    question: {
      prompt: "Why couldn't AWS update its status page at first?",
      options: ["Engineers were locked out", "It was hosted on S3 itself", "DNS was down", "It needed a deploy"],
      answer: 1,
      why: "The dashboard's admin console depended on S3, the very thing that was down. AWS later made it run across regions.",
    },
    related: ["observability", "horizontal-scaling"],
  },

  // ───────────────────────── case studies ─────────────────────────
  {
    id: "case-discord-messages",
    format: "case-study",
    title: "How Discord stores trillions of messages",
    topic: "databases",
    difficulty: 3,
    hook: "177 database nodes, constant firefighting. How did Discord get down to 72?",
    explanation:
      "Discord stored its messages in Cassandra. By 2022 that was 177 nodes holding trillions of messages, with latency spikes and lots of on-call work. They moved to ScyllaDB, a Cassandra-compatible database without Java garbage collection, and put Rust \"data services\" in front that merge identical requests. They ended up with 72 nodes and much steadier latency.",
    caseStudy: {
      company: "Discord",
      problem:
        "Busy channels create hot partitions: thousands of people reading the same rows at once. In Cassandra that caused cascading latency, Java garbage-collection pauses caused spikes, and compaction fell behind. Engineers were constantly nursing the cluster.",
      numbers: [
        { value: "177 → 72", label: "database nodes" },
        { value: "40–125 → 15 ms", label: "p99 read latency (historical messages)" },
        { value: "5–70 → 5 ms", label: "p99 insert latency" },
        { value: "3.2M/s", label: "peak migration speed (messages)" },
      ],
      approach: [
        "Switched to ScyllaDB: same data model as Cassandra, written in C++, no garbage-collection pauses.",
        "Added data services in Rust between the API and the database, one endpoint per query.",
        "Request coalescing: if many users ask for the same messages at once, query the database once and share the answer.",
        "Routed requests by channel with consistent hashing, so the same channel hits the same service instance.",
        "Wrote a migrator in Rust that cut the estimated migration from 3 months to 9 days.",
      ],
      result: "Switched over in May 2022: fewer, bigger nodes, steady p99 latency and far less on-call work.",
      source: { title: "Discord: How Discord Stores Trillions of Messages", url: "https://discord.com/blog/how-discord-stores-trillions-of-messages" },
    },
    takeaway: "Hot spots are often fixed above the database: coalesce duplicate reads before they reach it.",
    question: {
      prompt: "What does request coalescing do here?",
      options: [
        "Compresses messages before storing them",
        "Merges identical concurrent reads into one database query",
        "Batches writes once a minute",
        "Caches every message forever",
      ],
      answer: 1,
      why: "When many users load the same channel at the same moment, one query runs and all the waiting requests share its result.",
    },
    related: ["sharding", "caching"],
  },
  {
    id: "case-instagram-ids",
    format: "case-study",
    title: "Instagram's sortable IDs",
    topic: "system-design",
    difficulty: 3,
    hook: "Instagram needed unique IDs across thousands of database shards, with no central ID server. They packed it into 64 bits.",
    explanation:
      "When Instagram sharded PostgreSQL, auto-increment IDs stopped being unique. They wanted IDs that are 64 bits, sortable by time and made without a new service. Each ID packs the time in milliseconds, the logical shard and a per-shard counter, and the database itself generates it.",
    caseStudy: {
      company: "Instagram",
      problem:
        "Data was split across thousands of logical shards, so each shard's auto-increment counter would hand out the same numbers. UUIDs are 128 bits and not ordered by time. A separate ID service (like Twitter's Snowflake) would be one more system to run.",
      numbers: [
        { value: "64 bits", label: "per ID" },
        { value: "41", label: "bits of milliseconds since a custom epoch" },
        { value: "13", label: "bits of logical shard id" },
        { value: "1,024", label: "IDs per shard per millisecond (10-bit counter)" },
      ],
      approach: [
        "Thousands of logical shards, each a PostgreSQL schema, mapped onto far fewer physical servers.",
        "ID = time (41 bits) + shard id (13 bits) + sequence mod 1024 (10 bits).",
        "Generate it inside PostgreSQL with a small PL/pgSQL function: nothing new to deploy.",
      ],
      result: "Unique IDs from every shard with no coordination, sortable by creation time. Any ID also tells you which shard holds the row.",
      source: { title: "Instagram Engineering: Sharding & IDs at Instagram", url: "https://instagram-engineering.com/1cf5a71e5a5c" },
    },
    takeaway: "Put time first in an ID and it sorts by creation time; put the shard in it and you know where the row lives.",
    question: {
      prompt: "Why put the timestamp in the highest bits?",
      options: ["To make IDs shorter", "So sorting by ID sorts by creation time", "For encryption", "So IDs never repeat across years"],
      answer: 1,
      why: "Numbers compare from the highest bits first, so a later millisecond always gives a larger ID, whatever the shard or counter.",
    },
    related: ["sharding", "db-index"],
  },
  {
    id: "case-whatsapp-connections",
    format: "case-study",
    title: "WhatsApp: 2 million connections on one server",
    topic: "backend",
    difficulty: 3,
    hook: "In 2012, WhatsApp held over 2 million open connections on a single server. With Erlang.",
    explanation:
      "A chat app keeps a connection open to every online phone. WhatsApp ran its chat servers on FreeBSD and Erlang, whose lightweight processes make one-process-per-connection cheap. By measuring and removing contention in the OS and the runtime, they went from 1 million connections per server in 2011 to over 2 million in early 2012.",
    caseStudy: {
      company: "WhatsApp",
      problem:
        "Every online user holds a TCP connection open. More connections per server means far fewer servers, but past a point the OS and runtime spend their time fighting over locks instead of doing work.",
      numbers: [
        { value: "1M", label: "connections per server, September 2011" },
        { value: "2,277,845", label: "open sockets on one server, January 2012" },
        { value: "200k → 2M", label: "connections per server, mostly by fixing lock contention" },
      ],
      approach: [
        "One lightweight Erlang process per connection: cheap to create, isolated when it crashes.",
        "Tuned FreeBSD for huge numbers of sockets and file descriptors.",
        "Measured where time went under load and fixed lock contention in the kernel and the Erlang VM, including backported kernel fixes.",
      ],
      result: "Over 2 million concurrent connections per box. Their talks credited the jump from 200k to 2M mainly to contention fixes.",
      source: { title: "WhatsApp blog: 1 million is so 2011", url: "https://blog.whatsapp.com/1-million-is-so-2011" },
    },
    takeaway: "Past a point, scaling one machine is about removing contention, and you only find it by measuring under load.",
    question: {
      prompt: "Why does Erlang suit one-process-per-connection?",
      options: [
        "Its processes are OS threads",
        "Its processes are very lightweight and isolated",
        "It has no garbage collector",
        "It compiles to JavaScript",
      ],
      answer: 1,
      why: "Erlang processes are not OS threads: they're tiny, cheap to start, and one crashing doesn't take others down.",
    },
    related: ["process-vs-thread", "horizontal-scaling"],
  },

  // ───────────────────────── spot the bug ─────────────────────────
  {
    id: "bug-mutable-default-arg",
    format: "spot-the-bug",
    title: "The cart that remembers everyone",
    topic: "fundamentals",
    difficulty: 1,
    hook: "Every new shopping cart already has the last customer's items in it. Find the bug.",
    explanation:
      "In Python, a default argument value is created once, when the function is defined, not each time it's called. A mutable default like [] is therefore shared by every call that doesn't pass its own list.",
    bug: {
      language: "python",
      code: `def add_item(item, cart=[]):
    cart.append(item)
    return cart

alice = add_item("book")
bob = add_item("pen")
print(bob)   # ?`,
      bugLines: [1],
      reveal: "cart=[] is evaluated once. Alice and Bob get the same list object, so bob prints ['book', 'pen'].",
      fixed: `def add_item(item, cart=None):
    if cart is None:
        cart = []        # a new list on every call
    cart.append(item)
    return cart`,
    },
    takeaway: "Never use a mutable default argument in Python; default to None and create the object inside.",
    question: {
      prompt: "When is a Python default argument value created?",
      options: ["On every call", "Once, when the function is defined", "When the module is imported twice", "Only for lists"],
      answer: 1,
      why: "Defaults are evaluated once at definition time and reused, which is harmless for numbers and strings but shared for lists and dicts.",
    },
    related: ["race-condition"],
  },
  {
    id: "bug-async-foreach",
    format: "spot-the-bug",
    title: "“Done” before anything is saved",
    topic: "fundamentals",
    difficulty: 2,
    hook: "The log says \"all saved\". The database is empty. Find the bug.",
    explanation:
      "Array.forEach ignores what its callback returns. An async callback returns a promise, so forEach starts every save and moves on immediately without waiting. Anything after it runs before the saves finish, and their errors go unhandled.",
    bug: {
      language: "javascript",
      code: `async function saveAll(users) {
  users.forEach(async (u) => {
    await db.save(u);
  });
  console.log("all saved");
}`,
      bugLines: [2, 3, 4],
      reveal: "forEach doesn't await the promises its callback returns. \"all saved\" prints straight away, and failed saves become unhandled rejections.",
      fixed: `async function saveAll(users) {
  // in parallel:
  await Promise.all(users.map((u) => db.save(u)));
  // or one at a time:
  // for (const u of users) await db.save(u);
  console.log("all saved");
}`,
    },
    takeaway: "Don't pass async callbacks to forEach; use Promise.all with map, or a for…of loop with await.",
    question: {
      prompt: "Which version waits for every save, one after another?",
      options: ["users.forEach(async u => await save(u))", "for (const u of users) await save(u)", "users.map(save)", "setTimeout(() => users.forEach(save))"],
      answer: 1,
      why: "for…of with await waits for each save before the next. Promise.all(users.map(save)) also waits, but runs them in parallel.",
    },
    related: ["race-condition"],
  },
  {
    id: "bug-check-then-act",
    format: "spot-the-bug",
    title: "The double withdrawal",
    topic: "databases",
    difficulty: 2,
    hook: "A user with ₹100 withdrew ₹100 twice. Find the bug.",
    explanation:
      "The code reads the balance, checks it, then writes a new one. Two requests can both read 100 before either writes, both pass the check, and both withdraw. This check-then-act race is behind many double-spend bugs.",
    bug: {
      language: "python",
      code: `def withdraw(user_id, amount):
    balance = db.query(
        "SELECT balance FROM accounts WHERE id = %s", (user_id,))
    if balance >= amount:
        db.execute(
            "UPDATE accounts SET balance = %s WHERE id = %s",
            (balance - amount, user_id))
        return "ok"
    return "insufficient funds"`,
      bugLines: [2, 4, 5],
      reveal: "Two requests run at once: both read 100, both pass the check, both write 0, and ₹200 goes out. The check and the update must happen as one step.",
      fixed: `def withdraw(user_id, amount):
    updated = db.execute(
        """UPDATE accounts SET balance = balance - %s
           WHERE id = %s AND balance >= %s""",
        (amount, user_id, amount))
    return "ok" if updated.rowcount == 1 else "insufficient funds"`,
    },
    takeaway: "Make check-and-update atomic: put the condition in the UPDATE, or lock the row with SELECT … FOR UPDATE.",
    question: {
      prompt: "Which fix stops the double withdrawal?",
      options: [
        "Add a retry if the update fails",
        "A conditional UPDATE … WHERE balance >= amount",
        "Cache the balance in Redis",
        "Read the balance twice",
      ],
      answer: 1,
      why: "The database checks and updates in one atomic statement, so only one of two concurrent requests can succeed.",
    },
    related: ["race-condition", "isolation-levels", "acid"],
  },

  // ───────────────────────── X vs Y ─────────────────────────
  {
    id: "vs-sql-nosql",
    format: "versus",
    title: "SQL vs NoSQL",
    topic: "databases",
    difficulty: 1,
    hook: "Postgres or MongoDB? The answer is less about scale than you think.",
    explanation:
      "Relational (SQL) databases store tables with a fixed schema, joins and strong transactions. Document databases (a common kind of NoSQL) store JSON-like documents with a flexible schema, read fast when data is shaped the way you query it, and are easy to spread across machines. Most apps start well on SQL.",
    versus: {
      left: {
        name: "SQL (e.g. PostgreSQL)",
        points: ["Tables, schema and joins", "Strong transactions (ACID)", "Ask new questions of old data easily", "Scales up a long way on one machine"],
        pickWhen: "your data is relational (users, orders, payments) or you're not sure yet.",
      },
      right: {
        name: "NoSQL documents (e.g. MongoDB)",
        points: ["Flexible JSON-like documents", "One read fetches a whole object", "Built to shard across machines", "Joins are limited or done in code"],
        pickWhen: "each record is self-contained and you know your access patterns up front.",
      },
      trap: "Choosing NoSQL \"for scale\" on day one, then rebuilding joins and transactions by hand. Postgres also stores JSON (jsonb) when you need some flexibility.",
    },
    takeaway: "Default to SQL; choose a document store for self-contained data with known access patterns.",
    question: {
      prompt: "A payments ledger needs money moved between two accounts safely. Which fits best?",
      options: ["A document store with no transactions", "A relational database with transactions", "A cache", "A message queue"],
      answer: 1,
      why: "Moving money must update both accounts or neither: that's exactly what ACID transactions guarantee.",
    },
    related: ["acid", "sharding", "db-index"],
  },
  {
    id: "vs-monolith-microservices",
    format: "versus",
    title: "Monolith vs microservices",
    topic: "system-design",
    difficulty: 2,
    hook: "Microservices didn't make your startup faster. Here's why.",
    explanation:
      "A monolith is one deployable app. Microservices split it into services that deploy separately and talk over the network. Microservices let many teams ship independently, but every call can now fail, be slow or return stale data, so you pay in operations and debugging.",
    versus: {
      left: {
        name: "Monolith",
        points: ["One codebase, one deploy", "Function calls, not network calls", "Easy to refactor and debug", "Can be split into modules inside"],
        pickWhen: "you have one or a few teams, or the product is still changing fast.",
      },
      right: {
        name: "Microservices",
        points: ["Teams deploy independently", "Scale hot parts separately", "Network failures and retries everywhere", "Needs tracing, CI/CD and on-call per service"],
        pickWhen: "many teams are blocking each other in one codebase, with clear boundaries between them.",
      },
      trap: "A \"distributed monolith\": services that must deploy together and call each other for every request. You get the costs of both and the benefits of neither.",
    },
    takeaway: "Start with a well-structured monolith; split out services when team size or scaling needs force it.",
    question: {
      prompt: "What is the main thing microservices buy you?",
      options: ["Faster function calls", "Independent deploys for separate teams", "Simpler debugging", "Fewer servers"],
      answer: 1,
      why: "The win is organisational: teams ship on their own schedule. Speed and simplicity usually get worse.",
    },
    related: ["circuit-breaker", "observability", "message-queues"],
  },
  {
    id: "vs-optimistic-pessimistic-locking",
    format: "versus",
    title: "Optimistic vs pessimistic locking",
    topic: "databases",
    difficulty: 2,
    hook: "Two people edit the same record. Lock it first, or check for conflicts later?",
    explanation:
      "Pessimistic locking takes a lock before changing a row (SELECT … FOR UPDATE), so others wait. Optimistic locking doesn't wait: each row has a version number, and an update only succeeds if the version hasn't changed since you read it. Otherwise you retry or tell the user.",
    versus: {
      left: {
        name: "Pessimistic",
        points: ["Lock first: SELECT … FOR UPDATE", "Others wait their turn", "No wasted work on conflicts", "Risk of waiting and deadlocks"],
        pickWhen: "conflicts are frequent and the work is short, like decrementing stock in a flash sale.",
      },
      right: {
        name: "Optimistic",
        points: ["No lock: read the version", "UPDATE … WHERE version = 7", "0 rows updated means someone else won", "Great when conflicts are rare"],
        pickWhen: "conflicts are rare or a person is editing slowly, like a profile form or a wiki page.",
      },
      trap: "Holding a pessimistic lock while waiting on a user or a slow API: every other request queues behind it.",
    },
    takeaway: "Lock when conflicts are common and quick; use version checks when conflicts are rare.",
    question: {
      prompt: "With optimistic locking, how do you know your update lost a conflict?",
      options: ["The database throws a deadlock", "The UPDATE matched 0 rows", "The read was slow", "A lock timeout"],
      answer: 1,
      why: "UPDATE … WHERE id = ? AND version = ? matches nothing if someone else changed the row first, so you re-read and retry.",
    },
    related: ["isolation-levels", "race-condition", "acid"],
  },
];
