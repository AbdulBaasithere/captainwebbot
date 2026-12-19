-- captainAI Chat Agent Supabase PostgreSQL Schema & Row-Level Security Policies
-- Run this script once in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. Chatbots table (each authenticated user can own 1 or more AI agent chatbots)
create table if not exists public.chatbots (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  website_url text not null,
  description text not null default '',
  prompt_config jsonb not null default '{}'::jsonb,
  widget_config jsonb not null default '{}'::jsonb,
  last_trained_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chatbots_owner_created
  on public.chatbots (owner_id, created_at desc);

-- 2. Knowledge sources table (crawled website pages, Shopify catalogs, FAQs, notes, files)
create table if not exists public.knowledge_sources (
  id text primary key,
  bot_id text not null references public.chatbots(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('website', 'faq', 'text', 'file')),
  title text not null,
  url text null,
  question text null,
  content text not null,
  word_count integer not null default 0,
  chunk_count integer not null default 1,
  status text not null default 'trained' check (status in ('trained', 'crawling', 'error')),
  error_message text null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_knowledge_sources_bot_updated
  on public.knowledge_sources (bot_id, updated_at desc);

create unique index if not exists idx_knowledge_sources_bot_url_unique
  on public.knowledge_sources (bot_id, url)
  where url is not null;

-- 3. Chat sessions table (visitor widget conversations & studio sandbox tests)
create table if not exists public.chat_sessions (
  id text primary key,
  bot_id text not null references public.chatbots(id) on delete cascade,
  visitor_label text not null,
  page_url text not null,
  source_channel text not null check (source_channel in ('widget', 'simulator')),
  status text not null default 'resolved' check (status in ('resolved', 'needs_review', 'escalated')),
  feedback text null check (feedback in ('positive', 'negative')),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chat_sessions_bot_updated
  on public.chat_sessions (bot_id, updated_at desc);

-- 4. Chat messages table (ordered user & assistant turns with citations and latency)
create table if not exists public.chat_messages (
  id text primary key,
  session_id text not null references public.chat_sessions(id) on delete cascade,
  bot_id text not null references public.chatbots(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  latency_ms integer null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_session_created
  on public.chat_messages (session_id, created_at asc);

-- Enable Row-Level Security (RLS) on all tables
alter table public.chatbots enable row level security;
alter table public.knowledge_sources enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;

-- Chatbots RLS: users only read/write/delete their own chatbots
drop policy if exists "chatbots_select_own" on public.chatbots;
create policy "chatbots_select_own"
  on public.chatbots for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "chatbots_insert_own" on public.chatbots;
create policy "chatbots_insert_own"
  on public.chatbots for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "chatbots_update_own" on public.chatbots;
create policy "chatbots_update_own"
  on public.chatbots for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "chatbots_delete_own" on public.chatbots;
create policy "chatbots_delete_own"
  on public.chatbots for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Knowledge sources RLS: users only read/write/delete sources for chatbots they own
drop policy if exists "knowledge_sources_select_own" on public.knowledge_sources;
create policy "knowledge_sources_select_own"
  on public.knowledge_sources for select
  to authenticated
  using (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "knowledge_sources_insert_own" on public.knowledge_sources;
create policy "knowledge_sources_insert_own"
  on public.knowledge_sources for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "knowledge_sources_update_own" on public.knowledge_sources;
create policy "knowledge_sources_update_own"
  on public.knowledge_sources for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "knowledge_sources_delete_own" on public.knowledge_sources;
create policy "knowledge_sources_delete_own"
  on public.knowledge_sources for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Chat sessions RLS: bot owners can inspect, test-insert & update status of sessions belonging to their bots
drop policy if exists "chat_sessions_select_own" on public.chat_sessions;
create policy "chat_sessions_select_own"
  on public.chat_sessions for select
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "chat_sessions_insert_own" on public.chat_sessions;
create policy "chat_sessions_insert_own"
  on public.chat_sessions for insert
  to authenticated
  with check (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "chat_sessions_update_own" on public.chat_sessions;
create policy "chat_sessions_update_own"
  on public.chat_sessions for update
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "chat_sessions_delete_own" on public.chat_sessions;
create policy "chat_sessions_delete_own"
  on public.chat_sessions for delete
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

-- Chat messages RLS: bot owners can read, test-insert, and delete messages belonging to their bots
drop policy if exists "chat_messages_select_own" on public.chat_messages;
create policy "chat_messages_select_own"
  on public.chat_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "chat_messages_insert_own" on public.chat_messages;
create policy "chat_messages_insert_own"
  on public.chat_messages for insert
  to authenticated
  with check (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "chat_messages_delete_own" on public.chat_messages;
create policy "chat_messages_delete_own"
  on public.chat_messages for delete
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

-- 5. Leads table (captured visitor name/email handoff requests from embedded widget)
create table if not exists public.leads (
  id text primary key,
  bot_id text not null references public.chatbots(id) on delete cascade,
  session_id text null references public.chat_sessions(id) on delete set null,
  name text not null,
  email text not null,
  phone text null,
  note text null,
  page_url text not null,
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_bot_created
  on public.leads (bot_id, created_at desc);

alter table public.leads enable row level security;

drop policy if exists "leads_select_own" on public.leads;
create policy "leads_select_own"
  on public.leads for select
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "leads_insert_own" on public.leads;
create policy "leads_insert_own"
  on public.leads for insert
  to authenticated
  with check (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "leads_update_own" on public.leads;
create policy "leads_update_own"
  on public.leads for update
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

drop policy if exists "leads_delete_own" on public.leads;
create policy "leads_delete_own"
  on public.leads for delete
  to authenticated
  using (
    exists (
      select 1 from public.chatbots b
      where b.id = bot_id and b.owner_id = (select auth.uid())
    )
  );

-- Explicit PostgreSQL role permissions (fixes "permission denied for table chatbots" errors)
grant usage on schema public to anon, authenticated, service_role;

grant all on table public.chatbots to service_role;
grant all on table public.knowledge_sources to service_role;
grant all on table public.chat_sessions to service_role;
grant all on table public.chat_messages to service_role;
grant all on table public.leads to service_role;

grant select, insert, update, delete on table public.chatbots to authenticated;
grant select, insert, update, delete on table public.knowledge_sources to authenticated;
grant select, insert, update, delete on table public.chat_sessions to authenticated;
grant select, insert, update, delete on table public.chat_messages to authenticated;
grant select, insert, update, delete on table public.leads to authenticated;

notify pgrst, 'reload schema';

