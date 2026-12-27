create table if not exists profiles (
  user_id text primary key,
  name text not null,
  diet text not null check (diet in ('veg', 'jain', 'eggetarian', 'nonveg')),
  allergens text[] not null default '{}',
  city text not null,
  area text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  budget integer not null check (budget > 0),
  version integer not null default 1
);

create table if not exists mcp_tokens (
  token_hash text primary key,
  user_id text not null references profiles on delete cascade,
  chat_allergens text[] not null default '{}',
  expires_at timestamptz not null
);
create index if not exists mcp_tokens_user on mcp_tokens (user_id);

create table if not exists carts (
  user_id text primary key references profiles on delete cascade,
  restaurant_id text,
  version integer not null default 1
);

create table if not exists cart_items (
  user_id text not null references carts on delete cascade,
  dish_id text not null,
  quantity integer not null check (quantity between 1 and 99),
  primary key (user_id, dish_id)
);

create table if not exists orders (
  id text primary key,
  user_id text not null references profiles on delete cascade,
  restaurant_id text not null,
  items jsonb not null,
  address text not null,
  total integer not null,
  eta_minutes integer not null,
  placed_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create index if not exists orders_user on orders (user_id, placed_at desc);

create table if not exists confirmations (
  id_hash text primary key,
  user_id text not null references profiles on delete cascade,
  stage integer not null check (stage in (1, 2)),
  cart_version integer not null,
  profile_version integer not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  order_id text unique references orders
);
create index if not exists confirmations_user on confirmations (user_id);

create table if not exists rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 1
);

create table if not exists chats (
  id uuid primary key,
  user_id text not null references profiles on delete cascade,
  title text not null,
  messages jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists chats_user on chats (user_id, updated_at desc);

create table if not exists food_memory (
  user_id text primary key references profiles on delete cascade,
  enabled boolean not null default true,
  preferences jsonb not null default '[]'::jsonb
);

create table if not exists model_connections (
  user_id text not null references "user"(id) on delete cascade,
  provider text not null check (provider in ('openrouter', 'gemini', 'openai', 'anthropic')),
  encrypted_key text not null,
  primary key (user_id, provider)
);

create table if not exists agent_links (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references profiles on delete cascade,
  client_hash text not null,
  can_order boolean not null,
  created_at timestamptz not null default now(),
  code_hash text unique,
  challenge text,
  access_hash text unique,
  access_expires timestamptz,
  refresh_hash text unique
);
create index if not exists agent_links_user on agent_links (user_id);

create table if not exists codex_sessions (
  user_id text primary key references "user"(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  encrypted_session text,
  models text[] not null default '{}',
  busy_until timestamptz
);

create table if not exists native_agents (
  user_id text not null references "user"(id) on delete cascade,
  agent text not null check (agent in ('claude', 'antigravity')),
  box_name text unique not null,
  models text[] not null default '{}',
  busy_until timestamptz,
  expires_at timestamptz not null,
  primary key (user_id, agent)
);
