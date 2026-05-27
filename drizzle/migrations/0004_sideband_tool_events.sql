create table if not exists tool_events (
  id text primary key,
  session_id text not null references practice_sessions(id) on delete cascade,
  realtime_call_id text,
  provider_call_id text,
  tool_name text not null,
  status text not null,
  arguments_json jsonb not null,
  result_json jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists tool_events_session_created_idx
  on tool_events(session_id, created_at desc);

create index if not exists tool_events_tool_name_idx
  on tool_events(tool_name);
