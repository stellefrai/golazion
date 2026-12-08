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
