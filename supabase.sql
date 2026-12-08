-- Paste this into Supabase > SQL Editor and click Run.
create table if not exists plays (
  uid    text primary key,
  secret text not null,
  date   text not null,
  name   text default '',
  score  int  default 0,
  picks  jsonb default '[]'::jsonb,
  done   boolean default false,
  ts     bigint
);
create index if not exists plays_date_idx on plays (date);

-- Lock the table: only the website's server (with the secret key) can read or write it.
alter table plays enable row level security;

-- Answers learned from the AI referee
create table if not exists learned (qi int not null, name text not null, tier int default 4, aliases jsonb default '[]'::jsonb, created bigint, primary key (qi, name));
alter table learned enable row level security;
grant select, insert, update on table learned to service_role;
