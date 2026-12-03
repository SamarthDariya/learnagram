# Product Requirements Document (PRD)

## 1. Product Overview

### Working Name
**ScrollLearn** — working name only.

### Product Vision

Build a learning platform where users learn by **scrolling through short, structured learning units**, similar to the interaction model of Instagram Reels/TikTok, but optimized for knowledge acquisition rather than entertainment.

Instead of searching for a course, watching a 2-hour lecture, or reading a long article, a user should be able to open the product and immediately start learning.

> **Open → Scroll → Learn → Recall → Repeat**

The initial launch will focus exclusively on **Software Engineering**.

The underlying platform will eventually support any subject.

---

# 2. Problem Statement

Modern learning resources have three major problems:

1. **High activation energy**
   - Users need to decide what to study.
   - They need to find a course/video/article.
   - They often spend more time choosing than learning.

2. **Learning content is often too long**
   - A user may have only 5–15 minutes.
   - Existing resources frequently require committing to an entire lesson or course.

3. **Short-form content is optimized for entertainment**
   - TikTok, Instagram and YouTube Shorts provide effortless consumption.
   - However, educational content is not always structured for progressive learning.

### Problem to solve

> Give users a way to learn meaningful concepts during small pockets of time using an effortless scrolling interface.

---

# 3. Product Goal

Create the simplest possible experience for consuming high-quality educational concepts:

> **One swipe = one useful thing learned.**

The first version should prove that users will repeatedly return to a swipe-based educational feed.

---

# 4. Target Users

## Primary User

### Software Engineers / Engineering Students

Examples:

- CS students
- SDE interview candidates
- Junior software engineers
- Developers switching to backend
- Engineers preparing for system design
- Developers wanting to strengthen fundamentals

### User characteristics

They:

- Have limited time.
- Consume technical content online.
- Already use YouTube/LinkedIn/Reddit/etc.
- Want to improve their skills but struggle with consistency.
- Often have fragmented knowledge rather than completely missing knowledge.

---

# 5. Initial Subject

## Software Engineering

Initial content categories:

### Programming Fundamentals
- OOP
- Memory
- Concurrency
- Processes vs threads
- Data structures
- Algorithms

### Backend
- REST
- HTTP
- Authentication
- Authorization
- APIs
- Webhooks
- Idempotency

### Databases
- SQL
- Indexes
- Transactions
- ACID
- Isolation levels
- Replication
- Sharding
- Query optimization

### System Design
- Caching
- Load balancing
- Message queues
- Rate limiting
- CAP theorem
- Consistency
- Distributed systems
- Service discovery
- Circuit breakers

### Infrastructure
- Docker
- Kubernetes
- AWS
- CI/CD
- Observability
- Logging
- Monitoring

### Engineering Practices
- Testing
- Git
- Code review
- Design patterns
- Debugging
- Architecture

---

# 6. Core Product Experience

The primary screen is a **full-screen vertical learning feed**.

Example:

```text
┌─────────────────────────────┐
│ System Design               │
│                             │
│      What is                │
│      idempotency?           │
│                             │
│ ─────────────────────────── │
│                             │
│ An operation is idempotent  │
│ when performing it multiple │
│ times produces the same     │
│ result as performing it     │
│ once.                       │
│                             │
│ PUT /users/123              │
│                             │
│ Why does this matter?       │
│                             │
│ Payment APIs + retries      │
│                             │
│             ↑ Swipe         │
└─────────────────────────────┘
```

User swipes up.

Next concept appears.

---

# 7. Learning Unit

Every piece of content should follow a consistent structure.

## Concept Card

### Required

**1. Hook**

A short question or statement.

Example:

> Why can a database become slow even when the query looks simple?

**2. Core explanation**

Approximately 50–150 words.

**3. Example**

Real-world or code example.

**4. Key takeaway**

One sentence.

### Optional

**5. Visual**

Diagram / animation / illustration.

**6. Question**

A quick recall/application question.

**7. Answer**

Shown after interaction.

**8. Related concepts**

Links to concepts the user should learn next.

---

# 8. Feed Behaviour

The feed should feel instantaneous.

### Swipe up

Load next concept.

### Swipe down

Return to previous concept.

### Tap

Open expanded explanation.

### Bookmark

Save concept.

### "I know this"

Remove concept from immediate learning queue and reduce its frequency.

### "Teach me more"

Show deeper explanation / related concepts.

### Question

User answers before seeing explanation/answer.

---

# 9. Learning Modes

The MVP should have three modes.

## Mode 1 — Discover

Randomized/high-quality feed.

> "Give me something useful to learn."

Best for casual learning.

---

## Mode 2 — Topic

User chooses a category.

Example:

```text
Software Engineering

Backend
System Design
Databases
AWS
DSA
Programming
DevOps
```

The feed then stays within that topic.

---

## Mode 3 — Learning Path

Structured progression.

Example:

```text
System Design

1. Client-server architecture
2. HTTP
3. Load balancing
4. Caching
5. Database replication
6. Message queues
7. Consistency
8. Sharding
9. Rate limiting
10. Distributed systems
```

The user can therefore either **explore** or **systematically learn**.

---

# 10. Onboarding

MVP onboarding should take less than 30 seconds.

### Screen 1

> What do you want to learn?

Options:

- Software Engineering
- Programming
- System Design
- Databases
- DSA

For MVP, only Software Engineering needs to be active.

### Screen 2

> What's your level?

- Beginner
- Intermediate
- Advanced

### Screen 3

> How much time do you want to learn?

- 5 min/day
- 10 min/day
- 20 min/day
- No limit

Then immediately enter the feed.

---

# 11. Progress

Users should see lightweight progress rather than a traditional LMS dashboard.

Example:

```text
🔥 7 day streak

Today
████████░░  8/10 concepts

Learned
143 concepts

Topics
Backend       ████████
Databases     █████
System Design ████
AWS           ███
```

Avoid excessive gamification in MVP.

The primary goal is learning, not collecting points.

---

# 12. Retention Mechanisms

## Daily Learning Goal

Example:

> Learn 10 concepts today.

## Streak

Track consecutive learning days.

## Spaced Repetition

Concepts that the user struggled with should periodically return.

Example:

```text
Day 1
Learn idempotency

Day 3
Question about idempotency

Day 7
Real-world scenario involving idempotency
```

This is important because the product should eventually optimize for **retention of knowledge**, not simply content consumption.

---

# 13. Content Recommendation

The feed should eventually personalize itself.

Initial algorithm:

```text
User level
+
Selected topic
+
Concept difficulty
+
Previously seen concepts
+
Bookmarked concepts
+
Knowledge gaps
```

Later:

```text
User behaviour
+
Answer accuracy
+
Time spent
+
Skipped concepts
+
Repeated concepts
+
Topic preferences
```

The goal is:

> Show the user the most valuable next concept.

---

# 14. Content Architecture

A concept should not exist as an isolated card.

Concepts should form relationships.

Example:

```text
HTTP
 │
 ├── REST
 │    └── Idempotency
 │
 ├── HTTP caching
 │
 └── Load balancing
       │
       └── Horizontal scaling
```

Each concept can contain:

```text
Concept
├── Title
├── Hook
├── Explanation
├── Example
├── Visual
├── Question
├── Answer
├── Difficulty
├── Topic
├── Prerequisites
├── Related concepts
└── Learning objectives
```

This creates the foundation for personalized learning paths.

---

# 15. Content Creation System

A content management interface will be required.

Admin should be able to:

- Create concept
- Edit concept
- Add examples
- Add questions
- Add images
- Define difficulty
- Define category
- Define prerequisites
- Define related concepts
- Preview mobile experience
- Publish/unpublish
- Schedule content

### Content status

```text
Draft
↓
Review
↓
Approved
↓
Published
↓
Archived
```

---

# 16. AI-Assisted Content

AI may be used internally to accelerate content production.

For example:

```text
Input:
"Explain database indexing to an intermediate backend engineer."

AI generates:
- Hook
- Explanation
- Example
- Question
- Answer
- Related concepts
```

However, AI-generated content must go through validation.

### Principle

> AI generates; humans curate.

The product should not become an unverified AI-content dump.

---

# 17. Search

MVP search should support:

- Concept search
- Topic search

Example:

Search:

> "Redis"

Results:

```text
Redis
Redis caching
Redis persistence
Redis replication
Redis transactions
Redis vs Memcached
```

---

# 18. User Accounts

MVP should allow anonymous usage.

Optional account creation should enable:

- Progress synchronization
- Bookmarks
- Streaks
- Personalized recommendations
- Learning history

Do not force registration before the user experiences the product.

---

# 19. Platform

## Phase 1

**Mobile-first website / PWA**

Requirements:

- Responsive
- Touch optimized
- Full-screen feed
- Swipe gestures
- Fast loading
- Installable as PWA
- Works well on Android Chrome
- Works on iOS Safari

No native application initially.

---

# 20. Technical Architecture

A simple architecture is preferred for MVP.

### Frontend

Possible:

- Next.js / React
- TypeScript
- Tailwind CSS

### Backend

Possible:

- Node.js / TypeScript
- PostgreSQL

Alternative:

- Django + PostgreSQL

### Infrastructure

Start simple.

```text
User
  ↓
Web App
  ↓
API
  ↓
PostgreSQL
```

Add:

- Redis
- CDN
- queues
- recommendation infrastructure

only when actual usage requires them.

---

# 21. Core Data Model

### User

```text
id
email
level
created_at
```

### Concept

```text
id
title
hook
content
example
question
answer
difficulty
topic_id
status
created_at
```

### Topic

```text
id
name
parent_topic_id
```

### UserConcept

```text
user_id
concept_id
status
confidence
last_seen
times_seen
bookmarked
```

### ConceptRelationship

```text
concept_id
related_concept_id
relationship_type
```

---

# 22. MVP Scope

## Must Have

- Mobile-first website
- Swipe feed
- Software Engineering category
- 100+ quality concepts
- Concept cards
- Categories
- Basic onboarding
- Bookmarking
- Progress tracking
- Basic search
- Admin content creation
- Anonymous usage
- Optional login

## Should Have

- Questions
- Answers
- Learning paths
- Streak
- PWA installation
- Basic personalization

## Not in MVP

- Native Android app
- Native iOS app
- Social feed
- User-generated content
- Comments
- Followers
- Creator economy
- Advertising
- Paid subscriptions
- Complex AI tutor
- Advanced recommendation ML

---

# 23. Success Metrics

The primary question is:

> **Do people actually want to keep learning through scrolling?**

### North Star Metric

**Weekly Learning Sessions**

A learning session = user consumes at least 5 concepts in one session.

---

### Activation

Percentage of new users who consume:

**≥5 concepts in their first session**

Target:

> 40%+

---

### Engagement

Track:

- Concepts/session
- Sessions/user/week
- Average session duration
- Swipe completion rate
- Concepts consumed/day

---

### Retention

Measure:

- D1
- D7
- D30

Particularly:

> Percentage of users returning voluntarily to learn again.

---

### Learning Quality

Eventually measure:

- Question accuracy
- Recall after 1 day
- Recall after 7 days
- Improvement in repeated questions

This prevents optimizing purely for addictive scrolling.

---

# 24. MVP Experiment

Before building a sophisticated platform:

### Experiment 1

Create:

**100 SDE concepts**

Put them into a simple mobile web feed.

No recommendation engine.

No accounts.

No AI.

No social features.

Launch to:

**50–100 engineers/students.**

Measure:

```text
Users
↓
First session
↓
5 concepts
↓
10 concepts
↓
Return next day
↓
Return next week
```

If users naturally consume 20–50 concepts per session, that is a strong signal.

---

# 25. Product Differentiation

The product is NOT:

> "Short educational content."

That is easy to copy.

The product should eventually become:

> **A personalized infinite learning feed backed by a structured knowledge graph.**

The differentiation comes from:

1. High-quality curation
2. Structured progression
3. Personalized sequencing
4. Spaced repetition
5. Extremely low friction
6. Mobile-native consumption
7. Knowledge relationships

---

# 26. Expansion Strategy

### Phase 1

**Software Engineering**

↓

### Phase 2

Add:

- Mathematics
- Finance
- Business
- Science

↓

### Phase 3

Allow users to choose:

> **What do you want to become better at?**

The system creates a personalized learning feed.

Example:

```text
I want to become a better
software architect.

↓
Personalized feed

System design
Databases
Distributed systems
Networking
Cloud
Architecture patterns
Case studies
```

---

# 27. Long-Term Vision

The long-term product should not feel like a course platform.

It should feel like:

> **Opening Instagram, except every swipe makes you smarter.**

The ultimate experience:

```text
Open app
   ↓
See useful concept
   ↓
Swipe
   ↓
Another concept
   ↓
Question
   ↓
Recall
   ↓
Related concept
   ↓
Personalized difficulty
   ↓
Knowledge compounds over time
```

The user should never have to ask:

> "What should I study today?"

The product should answer that automatically.

---

# 28. Key Product Principle

### Entertainment platforms optimize for:

**"How long can we keep you scrolling?"**

### This product should optimize for:

**"How much can you meaningfully learn before you leave?"**

That distinction should remain central as the product grows.

---

# 29. First Build

The first version should be deliberately small:

**One website.**

**One subject.**

**One feed.**

**100–200 excellent concepts.**

**One core interaction: swipe up to learn.**

The objective of V1 is not to build the ultimate education platform.

It is to answer one question:

> **Will people choose to learn by scrolling?**

If the answer is yes, then build the platform around it.