-- Fixes a gap in 0001_init.sql: application code upserts icp_configs
-- on conflict "name" (lib/icp-actions.ts, scripts/seed.ts), but the
-- column had no unique constraint for Postgres to match against.
alter table icp_configs add constraint icp_configs_name_key unique (name);
