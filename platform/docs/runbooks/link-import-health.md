# Link import: weekly success rate by shop

Run this once a week, read-only, against production (`Robes_p0`, schema `app`). It shows how many pasted links each shop let Robes read. The `fetch_status_403` column counts shops that block us; those links get the blocked card, which offers a screenshot (link import handoff, 16 Dec 2026).

It counts only jobs from 13 Dec 2026 12:52 UTC onwards. Before then, two bugs (`internal`, `fetch_no_product`) failed imports that should have worked.

```sql
select
  date_trunc('week', created_at)::date as week,
  lower(regexp_replace(substring(input->>'url' from '^https?://([^/:?#]+)'), '^www\.', '')) as domain,
  count(*) as total,
  count(*) filter (where status = 'succeeded') as succeeded,
  count(*) filter (where error = 'fetch_status_403') as blocked_403,
  count(*) filter (where status in ('failed', 'cancelled') and error is distinct from 'fetch_status_403') as other_errors
from app.generation_jobs
where kind = 'link_import'
  and created_at >= timestamptz '2026-12-13 12:52:00+00'
group by 1, 2
order by 1 desc, total desc;
```

The domain is the link's host without `www.`, as PostHog's `link_import_*` events name it. Jobs still queued or running count in `total` only.
