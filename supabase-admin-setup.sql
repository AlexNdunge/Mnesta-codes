-- Run this once in Supabase SQL Editor.
-- The PIN hash is written by set-admin-pin.js; the raw PIN is never stored.
create table if not exists public.admin_settings (
  id integer primary key check (id = 1),
  pin_hash text not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_settings enable row level security;
-- Intentionally create no anon/authenticated policies. Only the backend service role accesses this table.
