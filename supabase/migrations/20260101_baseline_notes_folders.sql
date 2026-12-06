-- notes / folders 테이블의 기준 정의 (baseline).
--
-- 왜: 이 두 테이블은 대시보드에서 손으로 만들어서 저장소에 정의가 없었다.
-- 그래서 열이 NULL 을 허용하는지, 기본값이 뭔지를 코드만 봐서는 알 수 없었고,
-- 2026-12 의 "tags 가 NULL 인 노트는 저장이 안 됨" 같은 문제가 숨어 있었다.
-- 운영 DB(2026-12-06 기준)의 실제 모양을 그대로 옮겨 적었다.
--
-- 운영 DB 에는 이미 있으므로 실행해도 바뀌는 것이 없다(전부 if not exists, 멱등).
-- 새 환경(스테이징·로컬)을 만들 때 다른 마이그레이션보다 먼저 돌리면 된다 —
-- 그래서 파일 이름의 날짜를 가장 앞에 두었다.
--
-- 여기 없는 것 (각자 다른 파일에 있다):
--   - RLS 정책            → 20261005_notes_folders_rls.sql
--   - 버전 기록 트리거     → 20260706_note_revisions.sql, 20261206_note_revisions_null_arrays.sql
--   - 폴더 경로 중복 방지  → 20260827_folders_unique_user_path.sql
--
-- 날짜·시각 열이 timestamptz 가 아니라 int8 인 것은 앱이 Date.now()(밀리초)를
-- 그대로 쓰기 때문이다. 저장 충돌 검사(updated_at 비교)도 이 값으로 한다.

create table if not exists public.notes (
  id          text   primary key,
  user_id     uuid   not null references auth.users(id) on delete cascade,
  type        text   not null,                -- daily / weekly / monthly / yearly / project
  title       text   not null,
  content     text   not null default '',
  date        text,                           -- daily: YYYY-MM-DD, weekly: YYYY-Www … / project 는 NULL
  file_path   text   not null,
  folder      text,                           -- 폴더 경로 문자열 ('Projects/My Project'), 미분류는 NULL
  -- 세 배열은 NULL 을 허용하지만(역사적 이유) 기본값은 '{}' 이다.
  -- note_revisions 쪽 같은 열은 NOT NULL 이라 NULL 이 들어가면 버전 기록 트리거가 막힌다.
  tags        text[] default '{}',
  mentions    text[] default '{}',
  backlinks   text[] default '{}',
  supersedes  text[] not null default '{}',
  created_at  bigint not null,
  updated_at  bigint not null
);

create index if not exists notes_user_type    on public.notes (user_id, type);
create index if not exists notes_user_date    on public.notes (user_id, date);
create index if not exists notes_user_updated on public.notes (user_id, updated_at desc);
create index if not exists notes_supersedes_idx on public.notes using gin (supersedes);
-- 날짜 노트는 유저당 날짜 하나 (같은 날의 데일리 노트가 두 번 생기지 않게)
create unique index if not exists notes_user_date_unique
  on public.notes (user_id, date) where date is not null;

create table if not exists public.folders (
  id         text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  parent_id  text,
  path       text not null
);

alter table public.notes   enable row level security;
alter table public.folders enable row level security;

-- 실시간 동기화(다른 기기·MCP 가 쓴 내용을 바로 반영)는 notes 만 구독한다
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notes'
  ) then
    alter publication supabase_realtime add table public.notes;
  end if;
end $$;
