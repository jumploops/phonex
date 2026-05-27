create table if not exists profiles (
  id text primary key,
  label text not null,
  created_at timestamptz not null default now()
);

create table if not exists practice_sessions (
  id text primary key,
  profile_id text not null references profiles(id) on delete cascade,
  status text not null,
  mode text not null,
  realtime_call_id text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  summary_json jsonb
);

create index if not exists practice_sessions_profile_id_idx
  on practice_sessions(profile_id);
