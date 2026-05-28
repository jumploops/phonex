alter table practice_sessions
  add column if not exists state_revision integer not null default 0;
