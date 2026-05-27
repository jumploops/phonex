create table if not exists audio_assets (
  id text primary key,
  cache_key text not null unique,
  kind text not null,
  model text not null,
  voice text not null,
  input_text text not null,
  instructions text not null,
  file_path text not null,
  mime_type text not null,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists audio_assets_kind_idx
  on audio_assets(kind);
