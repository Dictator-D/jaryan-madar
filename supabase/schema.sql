-- Jaryan Madar (جریان مدار) — Supabase / PostgreSQL Schema Migration
-- Run this SQL inside the Supabase SQL Editor before connecting the Node.js backend.
-- Access is intended exclusively via the backend server using SUPABASE_SERVICE_ROLE_KEY.

create table if not exists public.workflows (
  id text primary key,
  name text not null,
  description text not null default '',
  active boolean not null default false,
  nodes_json jsonb not null default '[]'::jsonb,
  edges_json jsonb not null default '[]'::jsonb,
  webhook_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.executions (
  id text primary key,
  workflow_id text not null references public.workflows(id) on delete cascade,
  workflow_name text not null,
  trigger_type text not null,
  status text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms integer not null default 0,
  error_summary text
);

create table if not exists public.execution_steps (
  id text primary key,
  execution_id text not null references public.executions(id) on delete cascade,
  node_id text not null,
  node_name text not null,
  node_type text not null,
  status text not null,
  attempt integer not null default 1,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms integer not null default 0,
  input_json jsonb,
  output_json jsonb,
  output_count integer not null default 0,
  error_message text,
  http_status integer,
  port_used text
);

create table if not exists public.credentials (
  id text primary key,
  name text not null,
  type text not null,
  metadata_json jsonb not null default '{}'::jsonb,
  encrypted_secret text not null,
  iv text not null,
  auth_tag text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.kv_store (
  key text primary key,
  value_json jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value_text text not null,
  is_encrypted boolean not null default false,
  iv text,
  auth_tag text,
  updated_at timestamptz not null default now()
);

create table if not exists public.webhook_captures (
  webhook_id text primary key,
  method text not null,
  headers_json jsonb not null default '{}'::jsonb,
  query_json jsonb not null default '{}'::jsonb,
  body_json jsonb,
  received_at timestamptz not null default now()
);

create table if not exists public.rss_seen (
  feed_url text not null,
  item_guid text not null,
  seen_at timestamptz not null default now(),
  primary key (feed_url, item_guid)
);

create table if not exists public.browser_sessions (
  profile text primary key,
  storage_state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_executions_workflow on public.executions(workflow_id);
create index if not exists idx_executions_started on public.executions(started_at desc);
create index if not exists idx_steps_execution on public.execution_steps(execution_id);

-- Lock down all tables from anonymous/public REST access.
-- Only the backend service_role key bypasses RLS.
alter table public.workflows enable row level security;
alter table public.executions enable row level security;
alter table public.execution_steps enable row level security;
alter table public.credentials enable row level security;
alter table public.kv_store enable row level security;
alter table public.settings enable row level security;
alter table public.webhook_captures enable row level security;
alter table public.rss_seen enable row level security;
alter table public.browser_sessions enable row level security;
