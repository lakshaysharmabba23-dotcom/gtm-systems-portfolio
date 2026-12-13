-- Last-seen text of a company's watched public pages (pricing, careers, team),
-- so the next scan can tell what changed. One row per (domain, page_key),
-- overwritten on every scan.
create table if not exists page_snapshots (
  id uuid primary key default gen_random_uuid(),
  domain text not null,
  page_key text not null,
  url text not null,
  content_lines text not null,
  fetched_at timestamptz not null default now(),
  unique (domain, page_key)
);
