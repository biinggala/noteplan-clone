-- "저장 실패: null value in column "tags" of relation "note_revisions"" 고치기.
--
-- 왜: notes 를 UPDATE 하면 trg_capture_note_revision 트리거가 '고치기 전' 행(old)을
-- note_revisions 에 복사한다. note_revisions.tags/mentions/backlinks 는 NOT NULL 인데
-- notes 쪽 같은 열은 NULL 을 허용한다. 예전 코드·가져오기 등으로 tags 가 NULL 인 채
-- 저장된 노트가 있으면, 그 노트는 본문을 고칠 때마다 트리거가 실패해 저장 자체가
-- 막힌다 (앱은 읽을 때 NULL 을 [] 로 바꿔 보여주므로 화면에서는 티가 안 난다).
--
-- 이 파일은 몇 번을 실행해도 결과가 같다(멱등).
--   1) 트리거가 NULL 을 '{}' 로 바꿔 기록한다 → 어떤 행이든 저장이 막히지 않는다.
--   2) 이미 NULL 인 행을 '{}' 로 채운다. 본문은 그대로라 버전 기록은 생기지 않는다.
--   3) 앞으로 열을 빼고 insert 해도 NULL 이 아니라 '{}' 가 들어가게 기본값을 준다.
--
-- 실행 전 확인 (몇 개가 걸려 있는지):
--   select count(*) from notes where tags is null or mentions is null or backlinks is null;

begin;

create or replace function capture_note_revision() returns trigger as $$
begin
  if old.content is distinct from new.content then
    insert into note_revisions (note_id, user_id, content, tags, mentions, backlinks, revised_at, captured_at)
    values (
      old.id, old.user_id, coalesce(old.content, ''),
      coalesce(old.tags, '{}'), coalesce(old.mentions, '{}'), coalesce(old.backlinks, '{}'),
      -- note_revisions 쪽은 전부 NOT NULL 이라 같은 이유로 막히지 않게 함께 감싼다
      coalesce(old.updated_at, (extract(epoch from now()) * 1000)::bigint),
      (extract(epoch from now()) * 1000)::bigint
    );
  end if;
  return new;
end;
$$ language plpgsql security definer;

update notes set tags      = '{}' where tags      is null;
update notes set mentions  = '{}' where mentions  is null;
update notes set backlinks = '{}' where backlinks is null;

alter table notes alter column tags      set default '{}';
alter table notes alter column mentions  set default '{}';
alter table notes alter column backlinks set default '{}';

commit;
