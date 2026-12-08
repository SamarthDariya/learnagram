/**
 * PRD §23 metrics from our own events table: `npm run metrics` (needs DATABASE_URL).
 *  - Activation: % of new devices with ≥5 concepts in their first session (target 40%+)
 *  - Learning sessions: sessions with ≥5 concepts, per week (north star)
 *  - Engagement: concepts per session, quiz accuracy
 *  - Retention: D1 / D7 / D30 return rates
 *  - Reported mistakes: posts users flagged as wrong, to fix first
 */
import { Pool } from "pg";

const QUERIES: Record<string, string> = {
  "Activation (≥5 concepts in first session)": `
    with first_session as (
      select distinct on (anon_id) anon_id, session_id
      from events order by anon_id, client_ts
    ), views as (
      select f.anon_id, count(distinct e.concept_id) as n
      from first_session f
      left join events e on e.session_id = f.session_id and e.type = 'concept_view'
      group by f.anon_id
    )
    select count(*) as new_devices,
           count(*) filter (where n >= 5) as activated,
           round(100.0 * count(*) filter (where n >= 5) / nullif(count(*), 0), 1) as activation_pct
    from views`,
  "Weekly learning sessions (≥5 concepts)": `
    with s as (
      select session_id, min(client_ts) as started, count(distinct concept_id) filter (where type = 'concept_view') as n
      from events group by session_id
    )
    select date_trunc('week', started)::date as week,
           count(*) as sessions,
           count(*) filter (where n >= 5) as learning_sessions,
           round(avg(n), 1) as avg_concepts_per_session
    from s group by 1 order by 1 desc limit 8`,
  "Quiz accuracy": `
    select count(*) as answers,
           round(100.0 * count(*) filter (where (props->>'correct')::boolean) / nullif(count(*), 0), 1) as accuracy_pct
    from events where type = 'quiz_answer'`,
  "Retention (returned on day N after first visit)": `
    with first_seen as (select anon_id, min(client_ts)::date as d0 from events group by anon_id),
    active as (select distinct anon_id, client_ts::date as d from events)
    select count(*) as devices,
           round(100.0 * count(*) filter (where exists (select 1 from active a where a.anon_id = f.anon_id and a.d = f.d0 + 1)) / nullif(count(*), 0), 1) as d1_pct,
           round(100.0 * count(*) filter (where exists (select 1 from active a where a.anon_id = f.anon_id and a.d = f.d0 + 7)) / nullif(count(*), 0), 1) as d7_pct,
           round(100.0 * count(*) filter (where exists (select 1 from active a where a.anon_id = f.anon_id and a.d = f.d0 + 30)) / nullif(count(*), 0), 1) as d30_pct
    from first_seen f`,
  "Reported mistakes (last 30 days, most reported first)": `
    select coalesce(props->>'post', concept_id) as post, props->>'v' as version, props->>'reason' as reason, props->>'slide' as slide,
      count(*) as reports, max(client_ts)::date as last
    from events where type = 'report' and client_ts > now() - interval '30 days'
    group by 1, 2, 3, 4 order by reports desc, last desc limit 30`,
  "Accounts": `
    select count(*) as users, count(*) filter (where created_at > now() - interval '7 days') as new_this_week from users`,
};

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    for (const [title, sql] of Object.entries(QUERIES)) {
      const { rows } = await pool.query(sql);
      console.log(`\n${title}`);
      console.table(rows);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
