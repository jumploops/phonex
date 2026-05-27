create table if not exists words (
  id text primary key,
  text text not null unique,
  level text not null,
  source text not null,
  decodable boolean not null,
  word_plan_json jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists activities (
  id text primary key,
  session_id text not null references practice_sessions(id) on delete cascade,
  type text not null,
  status text not null,
  phase text not null,
  sequence_index integer not null,
  word_id text not null references words(id),
  word_plan_json jsonb not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists activities_session_id_idx
  on activities(session_id);

create index if not exists activities_session_active_idx
  on activities(session_id)
  where status = 'active';
