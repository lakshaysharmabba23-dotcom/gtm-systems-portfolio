-- GTM Signal Engine — initial schema
-- Run in Supabase SQL editor, or `supabase db push` against a linked project.

create extension if not exists "pgcrypto";

-- ── ICP configuration (single-row-per-profile config, weights are jsonb) ──
create table if not exists icp_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'default',
  target_industries text[] not null default '{}',
  excluded_industries text[] not null default '{}',
  min_employees int,
  max_employees int,
  target_geographies text[] not null default '{}',
  min_funding_usd bigint,
  target_job_titles text[] not null default '{}',
  required_technologies text[] not null default '{}',
  weights jsonb not null default '{
    "industry": 20, "employee": 15, "geography": 10, "funding": 10,
    "technology": 10, "signal_strength": 20, "signal_recency": 15
  }'::jsonb,
  qualification_threshold int not null default 60,
  updated_at timestamptz not null default now()
);

-- ── Companies (entity-resolved) ───────────────────────────────────────────
create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text unique,
  industry text,
  employee_count int,
  country text,
  region text,
  funding_stage text,
  total_funding_usd bigint,
  technologies text[] not null default '{}',
  status text not null default 'new'
    check (status in ('new','qualified','reviewing','disqualified','contacted')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_companies_domain on companies (domain);
create index if not exists idx_companies_name on companies (lower(name));

-- Alternate names/domains that resolved to the same company (entity resolution audit trail).
create table if not exists company_aliases (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  alias_name text,
  alias_domain text,
  match_method text not null, -- 'domain' | 'exact_name' | 'fuzzy_name'
  match_confidence numeric not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_company_aliases_company on company_aliases (company_id);

-- ── Signals ────────────────────────────────────────────────────────────
create table if not exists signals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id) on delete set null,
  company_name text not null,
  domain text,
  signal_type text not null,
  signal_title text not null,
  signal_description text not null,
  source_url text not null,
  source_name text not null,
  detected_at timestamptz not null default now(),
  published_at timestamptz,
  raw_data jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (source_url, company_name)
);
create index if not exists idx_signals_company on signals (company_id);
create index if not exists idx_signals_detected_at on signals (detected_at desc);

-- ── Enrichment cache ──────────────────────────────────────────────────
create table if not exists enrichment_cache (
  id uuid primary key default gen_random_uuid(),
  domain text not null,
  provider text not null,
  payload jsonb not null,
  cost_usd numeric not null default 0,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (domain, provider)
);
create index if not exists idx_enrichment_cache_domain on enrichment_cache (domain);

-- ── Scores ────────────────────────────────────────────────────────────
create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  icp_config_id uuid references icp_configs(id) on delete set null,
  fit_score numeric not null,
  intent_score numeric not null,
  recency_score numeric not null,
  total_score numeric not null,
  qualified boolean not null,
  reasons jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_scores_company on scores (company_id);
create index if not exists idx_scores_total on scores (total_score desc);

-- ── Why-now analyses ──────────────────────────────────────────────────
create table if not exists why_now_analyses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  score_id uuid references scores(id) on delete set null,
  why_now text not null,
  likely_problem text not null,
  recommended_angle text not null,
  evidence jsonb not null default '[]'::jsonb,
  provider text not null,
  cost_usd numeric not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_why_now_company on why_now_analyses (company_id);

-- ── Job runs (observability) ──────────────────────────────────────────
create table if not exists job_runs (
  run_id uuid primary key default gen_random_uuid(),
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running','success','partial_failure','failed')),
  records_processed int not null default 0,
  records_created int not null default 0,
  records_skipped int not null default 0,
  errors jsonb not null default '[]'::jsonb
);
create index if not exists idx_job_runs_started_at on job_runs (started_at desc);
