import type { Note, NoteType, Folder } from '@/types/note'
import { format, addDays, startOfWeek, endOfWeek } from 'date-fns'

// 미니 캘린더와 동일: 일요일 시작 주 + CW 번호 규칙 (firstWeekContainsDate:4)
const WK = { weekStartsOn: 0 as const, firstWeekContainsDate: 4 as const }
import { v4 as uuidv4 } from 'uuid'
import { createClient } from '@/lib/supabase/client'
import { normalizeKey, renameWikiLinks, extractBacklinks, extractSupersedes, extractTags, extractMentions } from '@/lib/parser/noteParser'

// ── Supabase row → Note 변환 ─────────────────────────────────────────────────

function rowToNote(row: Record<string, unknown>): Note {
  return {
    id:        row.id as string,
    type:      row.type as NoteType,
    title:     row.title as string,
    content:   row.content as string,
    date:      row.date as string | undefined,
    filePath:  row.file_path as string,
    folder:    row.folder as string | undefined,
    tags:      (row.tags as string[]) ?? [],
    mentions:  (row.mentions as string[]) ?? [],
    backlinks: (row.backlinks as string[]) ?? [],
    supersedes: (row.supersedes as string[]) ?? [],
    createdAt: row.created_at as number,
    updatedAt: row.updated_at as number,
  }
}

function noteToRow(note: Partial<Note> & { id: string }, userId: string) {
  return {
    id:         note.id,
    user_id:    userId,
    type:       note.type,
    title:      note.title,
    content:    note.content ?? '',
    date:       note.date ?? null,
    file_path:  note.filePath,
    folder:     note.folder ?? null,
    tags:       note.tags ?? [],
    mentions:   note.mentions ?? [],
    backlinks:  note.backlinks ?? [],
    supersedes: note.supersedes ?? [],
    created_at: note.createdAt ?? Date.now(),
    updated_at: note.updatedAt ?? Date.now(),
  }
}

function rowToFolder(row: Record<string, unknown>): Folder {
  return {
    id:       row.id as string,
    name:     row.name as string,
    parentId: row.parent_id as string | undefined,
    path:     row.path as string,
  }
}

// ── 유저 ID 헬퍼 ─────────────────────────────────────────────────────────────

async function getUserId(): Promise<string> {
  const supabase = createClient()
  // getSession()은 localStorage에서 읽어 네트워크 불필요 — 언마운트 cleanup에서도 안전
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.user) throw new Error('로그인이 필요합니다')
  return session.user.id
}

/**
 * Supabase(PostgREST)는 한 번에 최대 1000행만 돌려준다. 몇 년 치 데일리 노트가
 * 쌓이면 1000을 넘는데, 그동안은 그 뒤가 조용히 잘려서 오래된 노트가 사이드바·
 * 검색·링크 후보에서 사라지고, [[링크]]를 누르면 중복 노트가 생기고, 가져오기
 * '건너뛰기'가 중복을 만들었다. 범위를 바꿔 가며 끝까지 받는다.
 */
async function fetchAllRows<T = Record<string, unknown>>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 1000,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1)
    if (error) throw error
    const rows = data ?? []
    out.push(...rows)
    if (rows.length < pageSize) return out
  }
}

// ── Note CRUD ─────────────────────────────────────────────────────────────────

/**
 * 날짜 키로 노트 찾기. type 을 주면 그 종류만 — 예전 가져오기가 주간/월간 노트를
 * 'YYYY-MM-DD' 날짜로 저장해 둔 탓에, 월요일·1일 데일리를 열면 주간·월간 노트가
 * 대신 열려 거기에 적히는 일이 있었다.
 */
export async function getNoteByDate(date: string, type?: NoteType): Promise<Note | undefined> {
  const supabase = createClient()
  const userId = await getUserId()
  // maybeSingle() 대신 limit(1) 사용 — 중복 행이 있어도 에러 없이 첫 번째 반환
  let q = supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .eq('date', date)
  if (type) q = q.eq('type', type)
  const { data, error } = await q
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(1)
  if (error) console.error('[getNoteByDate]', error)
  return data && data.length > 0 ? rowToNote(data[0]) : undefined
}

export async function getNoteById(id: string): Promise<Note | undefined> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)   // RLS 가 1차 방어, 이건 2차
    .maybeSingle()
  return data ? rowToNote(data) : undefined
}

export async function getAllNotes(): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const rows = await fetchAllRows((from, to) => supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to))
  return rows.map(rowToNote)
}

export async function getNotesByType(type: NoteType): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .eq('type', type)
    .order('date', { ascending: true })
  return (data ?? []).map(rowToNote)
}

/**
 * 이번 세션에서 삭제한 노트 id.
 *
 * 저장은 upsert라, 삭제 직후에 남아 있던 저장(자동저장 타이머, 페이지
 * 언마운트 시 저장 등)이 한 번만 돌아도 노트가 그대로 되살아난다.
 * 사이드바에서 지우면 노트 페이지는 삭제 사실을 모른 채 언마운트되므로
 * 화면 쪽 가드만으로는 못 막는다 — 저장 경로가 전부 여기를 지나므로
 * 여기서 한 번에 막는다.
 */
const deletedNoteIds = new Set<string>()

export async function upsertNote(note: Note): Promise<Note> {
  if (deletedNoteIds.has(note.id)) {
    console.warn('[upsertNote] 삭제된 노트라 저장을 건너뜀:', note.id)
    return note
  }
  const supabase = createClient()
  const userId = await getUserId()
  const row = noteToRow({ ...note, updatedAt: Date.now() }, userId)
  const { data, error } = await supabase
    .from('notes')
    .upsert(row, { onConflict: 'id' })
    .select()
    .single()
  if (error) throw error
  return rowToNote(data)
}

export type SaveResult =
  | { status: 'saved'; updatedAt: number }
  | { status: 'conflict'; latest: Note }
  | { status: 'missing' }
  | { status: 'deleted' }

/**
 * 본문 저장 — '내가 마지막으로 본 서버 버전(baseUpdatedAt)'일 때만 쓴다.
 *
 * 예전 저장은 (1) updated_at 을 읽어 비교하고 (2) 행 전체를 upsert 하는 두 단계라
 * 그 사이에 끼어든 다른 저장을 덮어쓸 수 있었고, 행 전체를 쓰다 보니 다른 곳에서
 * 바꾼 제목·폴더까지 옛 값으로 되돌렸다(이름을 바꿔도 다음 자동저장이 되돌림).
 * 이제는 본문에서 나오는 열만, 조건부 UPDATE 한 번으로 쓴다. 0행이 바뀌면 그 사이
 * 누가 고친 것 → 'conflict' 와 최신본을 돌려준다(합치는 건 호출자 몫).
 *
 * baseUpdatedAt=null 은 아직 서버에 없는 새 노트 — 행 전체를 insert 한다.
 */
export async function saveNoteContent(note: Note, baseUpdatedAt: number | null): Promise<SaveResult> {
  if (deletedNoteIds.has(note.id)) return { status: 'deleted' }
  const supabase = createClient()
  const userId = await getUserId()
  // 기기 시계가 뒤처져 있어도 값이 반드시 바뀌게 (조건부 저장의 기준이 되므로)
  const now = Math.max(Date.now(), (baseUpdatedAt ?? 0) + 1)

  if (baseUpdatedAt == null) {
    const row = noteToRow({ ...note, updatedAt: now }, userId)
    const { error } = await supabase.from('notes').insert(row)
    if (!error) return { status: 'saved', updatedAt: now }
    if ((error as { code?: string }).code !== '23505') throw error
    // 이미 있다(다른 탭·기기가 먼저 만듦) → 충돌로 처리
    const latest = await getNoteById(note.id)
    return latest ? { status: 'conflict', latest } : { status: 'missing' }
  }

  const { data, error } = await supabase
    .from('notes')
    .update({
      content:    note.content,
      tags:       note.tags,
      mentions:   note.mentions,
      backlinks:  note.backlinks,
      supersedes: note.supersedes ?? [],
      updated_at: now,
    })
    .eq('id', note.id)
    .eq('user_id', userId)
    .eq('updated_at', baseUpdatedAt)
    .select('updated_at')
  if (error) throw error
  if (data && data.length > 0) return { status: 'saved', updatedAt: data[0].updated_at as number }

  const latest = await getNoteById(note.id)
  return latest ? { status: 'conflict', latest } : { status: 'missing' }
}

/**
 * 다른 노트의 본문을 '최신본 위에서' 고친다 (예: 데일리에서 주간 할 일 체크).
 * 예전엔 화면에 들고 있던 옛 사본을 통째로 저장해, 그 사이 다른 곳에서 고친
 * 내용을 덮어썼다. transform 이 null 을 돌려주면 아무것도 하지 않는다.
 */
export async function updateNoteContentSafely(
  id: string,
  transform: (content: string) => string | null,
): Promise<Note | undefined> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const latest = await getNoteById(id)
    if (!latest) return undefined
    const next = transform(latest.content)
    if (next == null || next === latest.content) return latest
    const updated: Note = {
      ...latest,
      content: next,
      tags: extractTags(next),
      mentions: extractMentions(next),
      backlinks: extractBacklinks(next),
      supersedes: extractSupersedes(next),
    }
    const r = await saveNoteContent(updated, latest.updatedAt)
    if (r.status === 'saved') return { ...updated, updatedAt: r.updatedAt }
    if (r.status !== 'conflict') return undefined
  }
  throw new Error('다른 곳에서 계속 고치고 있어 저장하지 못했습니다')
}

/**
 * 노트 이름 변경 + 다른 노트에 있는 [[옛 제목]]까지 새 제목으로 따라가기.
 *
 * 링크를 찾을 때 backlinks 컬럼이 아니라 본문을 직접 훑는다 — backlinks는
 * 저장 시점에 파생된 값이라 대소문자·정규화가 어긋나면 놓칠 수 있는데,
 * 정작 고쳐야 하는 건 본문이기 때문.
 *
 * @returns 새 노트와, 링크가 고쳐진 다른 노트 수
 */
export async function renameNote(
  noteId: string,
  newTitle: string,
): Promise<{ note: Note; updatedLinks: number }> {
  const supabase = createClient()
  const userId = await getUserId()

  const { data: cur, error: findErr } = await supabase
    .from('notes').select('*').eq('user_id', userId).eq('id', noteId).single()
  if (findErr || !cur) throw findErr ?? new Error('노트를 찾을 수 없습니다')

  const oldTitle = cur.title as string
  // 링크 문법이 깨지지 않게 대괄호와 경로 구분자는 제거
  const title = normalizeKey(newTitle).replace(/[[\]/\\]/g, '').trim()
  if (!title) throw new Error('제목이 비어 있습니다')

  const now = Date.now()
  let updatedLinks = 0

  if (normalizeKey(oldTitle).trim() !== title) {
    const all = await fetchAllRows((from, to) => supabase
      .from('notes').select('id,content').eq('user_id', userId).order('id').range(from, to))

    for (const row of all) {
      const content = (row.content as string) ?? ''
      if (!content.includes('[[')) continue
      const next = renameWikiLinks(content, oldTitle, title)
      if (next === content) continue

      const { error } = await supabase
        .from('notes')
        .update({
          content: next,
          backlinks: extractBacklinks(next),
          supersedes: extractSupersedes(next),
          updated_at: now,
        })
        .eq('id', row.id as string)
        .eq('user_id', userId)
      if (error) throw error
      updatedLinks++
    }
  }

  // filePath의 파일명(베이스네임)도 제목을 따라간다
  const filePath = (cur.file_path as string ?? '').replace(/[^/]+\.md$/, `${title}.md`)
  const { data, error } = await supabase
    .from('notes')
    .update({ title, file_path: filePath, updated_at: now })
    .eq('id', noteId)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error

  return { note: rowToNote(data), updatedLinks }
}

export interface NoteRevision {
  id: string
  noteId: string
  content: string
  tags: string[]
  mentions: string[]
  backlinks: string[]
  revisedAt: number   // 이 버전이 "현재"였던 시점
  capturedAt: number  // 덮어써져서 기록된 시점
}

function rowToRevision(row: Record<string, unknown>): NoteRevision {
  return {
    id:         row.id as string,
    noteId:     row.note_id as string,
    content:    row.content as string,
    tags:       (row.tags as string[]) ?? [],
    mentions:   (row.mentions as string[]) ?? [],
    backlinks:  (row.backlinks as string[]) ?? [],
    revisedAt:  row.revised_at as number,
    capturedAt: row.captured_at as number,
  }
}

/** 노트의 이전 버전 목록 (최신순). DB 트리거(capture_note_revision)가 UPDATE 때마다 자동 기록. */
export async function getNoteRevisions(noteId: string, limit = 30): Promise<NoteRevision[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data, error } = await supabase
    .from('note_revisions')
    .select('*')
    .eq('note_id', noteId)
    .eq('user_id', userId)
    .order('revised_at', { ascending: false })
    .limit(limit)
  if (error) { console.error('[getNoteRevisions]', error); return [] }
  return (data ?? []).map(rowToRevision)
}

/** row 전체를 안 받아오는 가벼운 조회 — 저장 전 충돌(다른 기기가 그새 더 최신으로 고쳤는지) 검사용 */
export async function getNoteUpdatedAt(id: string): Promise<number | null> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data, error } = await supabase
    .from('notes')
    .select('updated_at')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !data) return null
  return data.updated_at as number
}

export async function deleteNote(id: string): Promise<void> {
  const supabase = createClient()
  // 삭제 표식을 먼저 세운다 — 삭제 요청이 오가는 동안 돌아버린 자동저장이
  // 노트를 되살리는 걸 막기 위해서.
  deletedNoteIds.add(id)
  const userId = await getUserId()
  const { error } = await supabase.from('notes').delete().eq('id', id).eq('user_id', userId)
  if (error) {
    // 삭제가 실패했으면(오프라인 등) 표식을 거둔다 — 남겨두면 화면엔 노트가
    // 그대로 있는데 이후 저장이 전부 '성공'처럼 보이며 아무것도 안 쓴다.
    deletedNoteIds.delete(id)
    throw error
  }
}

/** 특정 태그를 포함하는 노트 목록 (tags 배열 contains 쿼리) */
export async function getNotesByTag(tag: string): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .contains('tags', [tag])
    .order('updated_at', { ascending: false })
  return (data ?? []).map(rowToNote)
}

/** 특정 멘션을 포함하는 노트 목록 */
export async function getNotesByMention(mention: string): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .contains('mentions', [mention])
    .order('updated_at', { ascending: false })
  return (data ?? []).map(rowToNote)
}

// ── 위키링크 / 백링크 (제텔카스텐) ─────────────────────────────────────────

/** 앞머리 이모지/기호를 떼어낸 비교용 제목 (NotePlan은 "🎲 조선 검시관"을 [[조선 검시관]]으로 링크) */
/** ilike 패턴에서 %, _ 를 글자 그대로 */
function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, m => '\\' + m)
}
/** .or() 필터 문자열에 넣을 값 — 필터 구분자(, ( ))와 따옴표 제거 */
function escapeFilter(s: string): string {
  return escapeLike(s).replace(/[,()"]/g, ' ')
}

function bareTitle(s: string): string {
  return s.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase()
}

/**
 * 제목으로 노트 찾기. 위키링크 해석용이라 아래 순서로 관대하게 매칭한다.
 *   1) 제목 완전일치  2) 파일명 일치  3) 이모지 접두어 뗀 제목 일치
 * 한글 NFC/NFD 차이는 normalizeKey로 흡수.
 */
export async function getNoteByTitle(title: string): Promise<Note | undefined> {
  const supabase = createClient()
  const userId = await getUserId()
  const want = normalizeKey(title).trim()
  const wantLower = want.toLowerCase()

  // 제목 일치는 서버에서 먼저 찾는다 (대부분 여기서 끝난다)
  const { data: hit } = await supabase
    .from('notes').select('*').eq('user_id', userId).ilike('title', escapeLike(want))
    .order('updated_at', { ascending: false }).limit(1)
  if (hit && hit.length > 0) return rowToNote(hit[0])

  const rows = (await fetchAllRows((from, to) => supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to))).map(rowToNote)

  const exact = rows.find(n => normalizeKey(n.title).trim().toLowerCase() === wantLower)
  if (exact) return exact

  const byFile = rows.find(n => {
    const base = normalizeKey(n.filePath ?? '').split('/').pop()?.replace(/\.md$/, '') ?? ''
    return base.toLowerCase() === wantLower
  })
  if (byFile) return byFile

  return rows.find(n => bareTitle(normalizeKey(n.title)) === bareTitle(want))
}

/** 이 노트(title)를 [[위키링크]]로 참조하는 노트들 — Obsidian의 "Linked mentions" */
export async function getBacklinks(title: string): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .contains('backlinks', [normalizeKey(title).trim()])
    .order('updated_at', { ascending: false })
  return (data ?? []).map(rowToNote)
}

/**
 * 이 노트를 갈아치운 노트들 — `supersedes:: [[이 제목]]` 을 선언한 노트.
 * 보통 0개 또는 1개다. 여러 개면 가장 최근 것이 현재 버전.
 */
export async function getSupersededBy(title: string): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .contains('supersedes', [normalizeKey(title).trim()])
    .order('updated_at', { ascending: false })
  return (data ?? []).map(rowToNote)
}

export interface LinkTarget {
  id: string; title: string; type: NoteType; folder?: string
  updatedAt: number
  /** 이 노트가 [[링크]]로 참조된 횟수 — 제텔카스텐의 '허브 노트'를 위로 올리는 데 사용 */
  inbound: number
  /** 다른 노트가 supersedes로 이 노트를 갈아치웠는지 — 링크 후보에서 뒤로 민다 */
  superseded?: boolean
}

/** [[ 자동완성용 경량 목록 (content 제외) + 피참조 수 집계 */
export async function getLinkTargets(): Promise<LinkTarget[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const rows = await fetchAllRows((from, to) => supabase
    .from('notes')
    .select('id,title,type,folder,updated_at,backlinks,supersedes')
    .eq('user_id', userId)
    .order('id')
    .range(from, to))

  // 전체 노트의 backlinks를 모아 "제목 → 피참조 횟수" 집계
  const inboundBy = new Map<string, number>()
  // 누군가에게 갈아치워진 제목들 — 이제 링크 대상으로 권하면 안 된다
  const supersededTitles = new Set<string>()
  for (const r of rows) {
    for (const t of ((r.backlinks as string[]) ?? [])) {
      const k = normalizeKey(t).trim().toLowerCase()
      inboundBy.set(k, (inboundBy.get(k) ?? 0) + 1)
    }
    for (const t of ((r.supersedes as string[]) ?? [])) {
      supersededTitles.add(normalizeKey(t).trim().toLowerCase())
    }
  }

  return rows.map(r => {
    const title = r.title as string
    return {
      id: r.id as string,
      title,
      type: r.type as NoteType,
      folder: (r.folder as string) ?? undefined,
      updatedAt: (r.updated_at as number) ?? 0,
      inbound: inboundBy.get(normalizeKey(title).trim().toLowerCase()) ?? 0,
      superseded: supersededTitles.has(normalizeKey(title).trim().toLowerCase()),
    }
  })
}

export interface FacetItem {
  /** '#'/'@' 없는 알맹이. 계층은 슬래시로 (예: 'crng/이연주') */
  value: string
  uses: number
  /** 직접 쓰인 적은 없고 하위 항목의 상위 경로로만 존재 (예: 'crng/이연주'의 'crng') */
  isPrefix?: boolean
  /** 이 값을 접두어로 갖는 하위 항목 수 */
  children?: number
}

/**
 * #태그 / @멘션 자동완성 후보 — 이미 쓰인 값들을 사용 횟수와 함께 모은다.
 *
 * - 대소문자만 다른 표기는 하나로 합친다. 많이 쓴 표기를 대표로 삼는다
 *   (#Journal/travel 47 vs #journal/travel 1 처럼 갈려 있으면 둘 다 뜨는 게
 *   더 헷갈리므로).
 * - 중간 노드(예: 'crng/이연주'만 있고 'crng'는 없는 경우)도 만들어 넣어
 *   '@cr' 로도 상위를 고를 수 있게 한다. 이 항목은 isPrefix로 표시해
 *   실제로 쓰인 태그와 구분되게 한다.
 */
export async function getTagMentionFacets(): Promise<{ tags: FacetItem[]; mentions: FacetItem[] }> {
  const supabase = createClient()
  const userId = await getUserId()
  const data = await fetchAllRows((from, to) => supabase
    .from('notes').select('tags,mentions').eq('user_id', userId).order('id').range(from, to))

  interface Acc { uses: number; variants: Map<string, number> }

  const bump = (acc: Map<string, Acc>, value: string, n: number) => {
    const key = value.toLowerCase()
    const cur = acc.get(key) ?? { uses: 0, variants: new Map() }
    cur.uses += n
    if (n > 0) cur.variants.set(value, (cur.variants.get(value) ?? 0) + n)
    acc.set(key, cur)
  }

  const tally = (acc: Map<string, Acc>, lists: unknown) => {
    for (const raw of (lists as string[]) ?? []) {
      const v = normalizeKey(raw).trim().replace(/^[#@]/, '').replace(/\/+$/, '')
      if (!v) continue
      bump(acc, v, 1)
      // 상위 경로는 존재만 보장 (사용 횟수 0)
      const parts = v.split('/')
      for (let i = 1; i < parts.length; i++) bump(acc, parts.slice(0, i).join('/'), 0)
    }
  }

  const tags = new Map<string, Acc>()
  const mentions = new Map<string, Acc>()
  for (const row of data ?? []) {
    tally(tags, row.tags)
    tally(mentions, row.mentions)
  }

  const toList = (acc: Map<string, Acc>): FacetItem[] => {
    const keys = [...acc.keys()]
    return keys.map(key => {
      const { uses, variants } = acc.get(key)!
      // 대표 표기: 가장 많이 쓴 것 (동률이면 사전순으로 안정적이게)
      const value = [...variants].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? key
      const children = keys.filter(k => k.startsWith(key + '/')).length
      return { value, uses, children, ...(uses === 0 ? { isPrefix: true } : {}) }
    }).sort((a, b) => b.uses - a.uses)
  }

  return { tags: toList(tags), mentions: toList(mentions) }
}

/** folder가 null인 노트 (미분류) */
export async function getUnfiledNotes(): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .is('folder', null)
    .in('type', ['project'])   // project 타입만 (daily/weekly/monthly는 제외)
    .order('updated_at', { ascending: false })
  return (data ?? []).map(rowToNote)
}

export async function searchNotes(query: string): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    // , ( ) 는 PostgREST 필터 문법이라 그대로 넣으면 조건을 바꿔 버린다
    .or(`title.ilike.%${escapeFilter(query)}%,content.ilike.%${escapeFilter(query)}%`)
    .order('updated_at', { ascending: false })
    .limit(20)
  return (data ?? []).map(rowToNote)
}

// ── Bulk Import ───────────────────────────────────────────────────────────────

export interface BulkImportResult {
  imported: number
  skipped: number   // 이미 존재해서 건너뜀
  errors: number
  firstError?: string  // 디버깅용 첫 번째 에러 메시지
}

/**
 * 노트를 일괄 삽입합니다.
 * - onConflict='skip': 같은 file_path가 이미 있으면 건너뜀 (기본값)
 * - onConflict='overwrite': 기존 노트를 덮어씀
 * - onProgress: 처리된 누적 개수를 콜백으로 전달
 */
export async function bulkImportNotes(
  notes: Note[],
  opts: {
    onConflict?: 'skip' | 'overwrite'
    onProgress?: (done: number, total: number) => void
  } = {}
): Promise<BulkImportResult> {
  const { onConflict = 'skip', onProgress } = opts
  const supabase = createClient()
  const userId = await getUserId()

  // 1) 기존 filePath 목록을 한 번에 조회
  const existing = await fetchAllRows((from, to) => supabase
    .from('notes')
    .select('id, file_path')
    .eq('user_id', userId)
    .order('id')
    .range(from, to))

  const existingMap = new Map<string, string>()  // filePath → id
  for (const row of existing) {
    existingMap.set(row.file_path as string, row.id as string)
  }

  // 2) skip / overwrite 분류
  const toInsert: Note[] = []
  const toUpdate: Note[] = []
  let skipped = 0
  let firstError: string | undefined

  // 한 번에 고른 파일 중 같은 경로(예: 같은 이름의 .txt 와 .md)는 하나만 — 뒤엣것 우선
  const byPath = new Map<string, Note>()
  for (const note of notes) byPath.set(note.filePath, note)
  const dupInBatch = notes.length - byPath.size
  skipped += dupInBatch

  for (const note of byPath.values()) {
    const existingId = existingMap.get(note.filePath)
    if (existingId) {
      if (onConflict === 'overwrite') {
        toUpdate.push({ ...note, id: existingId })
      } else {
        skipped++
      }
    } else {
      toInsert.push(note)
    }
  }

  let imported = 0
  let errors = 0
  const total = toInsert.length + toUpdate.length
  let done = 0

  // 3) 신규 노트 일괄 insert (50개씩)
  const CHUNK = 50
  for (let i = 0; i < toInsert.length; i += CHUNK) {
    const chunk = toInsert.slice(i, i + CHUNK)
    const rows = chunk.map(n => noteToRow(n, userId))
    const { error } = await supabase.from('notes').insert(rows)
    if (!error) {
      imported += chunk.length
    } else {
      // 한 행이 문제면 50개 묶음 전체가 실패한다 — 한 개씩 다시 넣어 나머지는 살린다
      console.error('[bulkImport insert]', error)
      for (const row of rows) {
        const { error: e1 } = await supabase.from('notes').insert(row)
        if (e1) { errors++; firstError ??= `${row.file_path}: ${e1.message}` } else imported++
      }
    }
    done += chunk.length
    onProgress?.(done + skipped, notes.length)
  }

  // 4) 기존 노트 overwrite (50개씩)
  for (let i = 0; i < toUpdate.length; i += CHUNK) {
    const chunk = toUpdate.slice(i, i + CHUNK)
    const rows = chunk.map(n => noteToRow({ ...n, updatedAt: Date.now() }, userId))
    const { error } = await supabase
      .from('notes')
      .upsert(rows, { onConflict: 'id' })
    if (error) {
      console.error('[bulkImport upsert]', error)
      errors += chunk.length
      firstError ??= error.message
    } else {
      imported += chunk.length
    }
    done += chunk.length
    onProgress?.(done + skipped, notes.length)
  }

  return { imported, skipped, errors, firstError }
}

// ── Daily / Weekly Note 자동 생성 ────────────────────────────────────────────

export async function getOrCreateDailyNote(dateStr: string): Promise<Note> {
  const supabase = createClient()
  const userId = await getUserId()

  const [year, month, day] = dateStr.split('-').map(Number)
  const dateObj = new Date(year, month - 1, day)

  const row = {
    id:         uuidv4(),
    user_id:    userId,
    type:       'daily' as const,
    title:      dateStr,
    content:    `# ${format(dateObj, 'MMMM d, yyyy')}\n\n## Tasks\n\n## Notes\n`,
    date:       dateStr,
    file_path:  `Calendar/${dateStr.replace(/-/g, '')}.md`,
    folder:     null,
    tags:       [] as string[],
    mentions:   [] as string[],
    backlinks:  [] as string[],
    supersedes: [] as string[],
    created_at: Date.now(),
    updated_at: Date.now(),
  }

  // 먼저 기존 노트 조회 — 있으면 바로 반환 (중복 생성 방지)
  const existing = await getNoteByDate(dateStr, 'daily')
  if (existing) return existing

  // 없으면 insert (중복 키 에러는 무시 — Strict Mode 이중 실행 대비)
  const { error } = await supabase.from('notes').insert(row)
  if (error && error.code !== '23505') {
    // 23505 = unique_violation (동시 요청으로 이미 생성됨) → 무시
    console.error('[getOrCreateDailyNote] insert error', error)
  }

  // 항상 DB에서 최신 fetch
  const note = await getNoteByDate(dateStr, 'daily')
  if (!note) throw new Error(`노트 생성 실패: ${dateStr}`)
  return note
}

// 주간 키(YYYY-WNN) → 그 주의 시작(일요일). 미니 캘린더 CW 번호와 일치.
function weekKeyToWeekStart(weekKey: string): Date {
  const [yearStr, weekPart] = weekKey.split('-W')
  const year = parseInt(yearStr)
  const week = parseInt(weekPart)
  // firstWeekContainsDate:4 → 1주차는 1/4이 든 주
  const startW1 = startOfWeek(new Date(year, 0, 4), WK)
  return addDays(startW1, (week - 1) * 7)
}

export async function getOrCreateWeeklyNote(weekKey: string): Promise<Note> {
  const supabase = createClient()
  const userId = await getUserId()

  const weekStart = weekKeyToWeekStart(weekKey)      // 일요일
  const weekEnd   = endOfWeek(weekStart, WK)          // 토요일
  const weekNum = weekKey.split('-W')[1]
  const year = weekKey.split('-W')[0]
  const rangeLabel = `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'MMM d, yyyy')}`
  const title = `Week ${parseInt(weekNum)}, ${year}`

  const row = {
    id:         uuidv4(),
    user_id:    userId,
    type:       'weekly' as const,
    title,
    content:    `# ${title}\n${rangeLabel}\n\n## Goals\n\n## Tasks\n\n## Notes\n`,
    date:       weekKey,
    file_path:  `Calendar/${weekKey}.md`,
    folder:     null,
    tags:       [] as string[],
    mentions:   [] as string[],
    backlinks:  [] as string[],
    supersedes: [] as string[],
    created_at: Date.now(),
    updated_at: Date.now(),
  }

  const existing = await getNoteByDate(weekKey, 'weekly')
  if (existing) return existing

  const { error } = await supabase.from('notes').insert(row)
  if (error && error.code !== '23505') {
    console.error('[getOrCreateWeeklyNote] insert error', error)
  }

  const note = await getNoteByDate(weekKey, 'weekly')
  if (!note) throw new Error(`주간 노트 생성 실패: ${weekKey}`)
  return note
}

export async function getOrCreateMonthlyNote(monthKey: string): Promise<Note> {
  // monthKey = "YYYY-MM"
  const supabase = createClient()
  const userId = await getUserId()

  const [yearStr, monthStr] = monthKey.split('-')
  const year  = parseInt(yearStr)
  const month = parseInt(monthStr)   // 1-based
  const firstDay = new Date(year, month - 1, 1)
  const title = format(firstDay, 'MMMM yyyy')
  const dateStr = `${yearStr}-${monthStr}-01`

  const row = {
    id:         uuidv4(),
    user_id:    userId,
    type:       'monthly' as const,
    title,
    content:    `# ${title}\n\n## Goals\n\n## Review\n\n## Notes\n`,
    date:       monthKey,          // "YYYY-MM" — date 컬럼에 monthKey 저장
    file_path:  `Calendar/${monthKey}.md`,
    folder:     null,
    tags:       [] as string[],
    mentions:   [] as string[],
    backlinks:  [] as string[],
    supersedes: [] as string[],
    created_at: Date.now(),
    updated_at: Date.now(),
  }

  const existing = await getNoteByDate(monthKey, 'monthly')
  if (existing) return existing

  const { error } = await supabase.from('notes').insert(row)
  if (error && error.code !== '23505') {
    console.error('[getOrCreateMonthlyNote] insert error', error)
  }

  const note = await getNoteByDate(monthKey, 'monthly')
  if (!note) throw new Error(`월간 노트 생성 실패: ${monthKey}`)
  return note
}

// ── 날짜 범위 노트 요약 (미니 캘린더 태스크·내용 점용) ───────────────────────

export async function getNoteSummariesByDateRange(
  startDate: string,
  endDate: string,
): Promise<Array<{ date: string; content: string }>> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data, error } = await supabase
    .from('notes')
    .select('date, content')
    .eq('user_id', userId)
    // 주간('2026-W49')·월간('2026-12') 노트도 date 열을 쓰고, 문자열 비교라 범위에 걸려 들어온다
    .eq('type', 'daily')
    .gte('date', startDate)
    .lte('date', endDate)
    .not('date', 'is', null)
  if (error) console.error('[getNoteSummariesByDateRange]', error)
  return (data ?? []) as Array<{ date: string; content: string }>
}

// ── Folder CRUD ──────────────────────────────────────────────────────────────

export async function getFolders(): Promise<Folder[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data, error } = await supabase
    .from('folders')
    .select('*')
    .eq('user_id', userId)
  // 에러를 조용히 []로 흘리면 호출부가 "폴더 없음"으로 오인한다.
  // (실제로 이게 PARA 기본 폴더가 실행마다 중복 생성된 원인)
  if (error) throw error
  return (data ?? []).map(rowToFolder)
}

export async function createFolder(name: string, parentPath?: string): Promise<Folder> {
  const supabase = createClient()
  const userId = await getUserId()
  const path = parentPath ? `${parentPath}/${name}` : name
  let parentId: string | undefined

  if (parentPath) {
    const { data } = await supabase
      .from('folders')
      .select('id')
      .eq('user_id', userId)
      .eq('path', parentPath)
      .maybeSingle()
    parentId = data?.id
  }

  const folder = { id: uuidv4(), user_id: userId, name, parent_id: parentId ?? null, path }
  const { data, error } = await supabase.from('folders').insert(folder).select().single()
  if (error) throw error
  return rowToFolder(data)
}

/** 노트를 다른 폴더로 이동 (folder + file_path 갱신). folderPath='' 이면 미분류. */
export async function moveNote(noteId: string, folderPath: string): Promise<void> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data: n } = await supabase
    .from('notes').select('file_path').eq('id', noteId).eq('user_id', userId).single()
  if (!n) return
  const base = (n.file_path as string).split('/').pop()
  const newFile = folderPath ? `Notes/${folderPath}/${base}` : `Notes/${base}`
  await supabase.from('notes')
    .update({ folder: folderPath || null, file_path: newFile, updated_at: Date.now() })
    .eq('id', noteId).eq('user_id', userId)
}

/**
 * 폴더를 다른 폴더 밑으로 이동. 자손 폴더 path + 내부 노트 folder/file_path를 cascade 갱신.
 * newParentPath=null 이면 최상위로. 자기 자신/자손으로의 이동은 거부.
 */
export async function moveFolder(folderId: string, newParentPath: string | null): Promise<void> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data: folderRow } = await supabase
    .from('folders').select('id, name, path').eq('id', folderId).eq('user_id', userId).single()
  if (!folderRow) return
  const oldPath = folderRow.path as string
  const name = folderRow.name as string
  const newPath = newParentPath ? `${newParentPath}/${name}` : name
  if (newPath === oldPath) return
  // 순환 방지: 새 부모가 자기 자신 또는 자손이면 거부
  if (newParentPath && (newParentPath === oldPath || newParentPath.startsWith(oldPath + '/'))) return

  // 새 parentId
  let parentId: string | null = null
  if (newParentPath) {
    const { data: p } = await supabase
      .from('folders').select('id').eq('user_id', userId).eq('path', newParentPath).maybeSingle()
    parentId = p?.id ?? null
  }

  // 자기 자신 + 자손 폴더 path 갱신
  const { data: allFolders } = await supabase
    .from('folders').select('id, path').eq('user_id', userId)
  for (const f of allFolders ?? []) {
    const p = f.path as string
    if (p === oldPath) {
      await supabase.from('folders').update({ path: newPath, parent_id: parentId }).eq('id', f.id).eq('user_id', userId)
    } else if (p.startsWith(oldPath + '/')) {
      await supabase.from('folders').update({ path: newPath + p.slice(oldPath.length) }).eq('id', f.id).eq('user_id', userId)
    }
  }

  // 영향받는 노트 folder + file_path 갱신
  const { data: notes } = await supabase
    .from('notes').select('id, folder, file_path').eq('user_id', userId)
  for (const n of notes ?? []) {
    const nf = n.folder as string | null
    if (!nf) continue
    if (nf === oldPath || nf.startsWith(oldPath + '/')) {
      const newFolder = newPath + nf.slice(oldPath.length)
      const base = (n.file_path as string).split('/').pop()
      await supabase.from('notes')
        .update({ folder: newFolder, file_path: `Notes/${newFolder}/${base}`, updated_at: Date.now() })
        .eq('id', n.id).eq('user_id', userId)
    }
  }
}

/**
 * 주어진 폴더 경로들을 idempotent하게 생성 (얕은 단계부터, 이미 있으면 skip).
 * import 시 하위 폴더(Projects/Cringe Friends 등)를 미리 만들어 노트가 트리에 보이게 함.
 */
export async function ensureFolders(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const supabase = createClient()
  const userId = await getUserId()
  const { data: existing } = await supabase
    .from('folders')
    .select('path')
    .eq('user_id', userId)
  const have = new Set((existing ?? []).map(r => r.path as string))

  // 얕은 경로부터 생성해야 parentId 조회가 성립
  const sorted = [...new Set(paths)].sort((a, b) => a.split('/').length - b.split('/').length)
  for (const path of sorted) {
    if (have.has(path)) continue
    const segs = path.split('/')
    const name = segs[segs.length - 1]
    const parentPath = segs.length > 1 ? segs.slice(0, -1).join('/') : undefined
    try {
      await createFolder(name, parentPath)
      have.add(path)
    } catch (e) {
      console.error('[ensureFolders]', path, e)
    }
  }
}

/** 폴더에 들어 있는 모든 노트의 (id, folder, file_path) */
async function notesInFolders(userId: string) {
  const supabase = createClient()
  return fetchAllRows((from, to) => supabase
    .from('notes').select('id, folder, file_path').eq('user_id', userId)
    .not('folder', 'is', null).order('id').range(from, to))
}
const inFolder = (folder: string | null, path: string) =>
  !!folder && (folder === path || folder.startsWith(path + '/'))

/**
 * 폴더 삭제 — 하위 폴더까지 지우고, 그 안의 노트는 지우지 않고 '미분류'로 옮긴다.
 *
 * 노트는 folder(경로 문자열)로 폴더에 붙어 있다. 예전엔 폴더 행만 지워서, 안의
 * 노트가 트리(해당 폴더 없음)에도 미분류(folder 가 null 이 아님)에도 안 보이는
 * 상태로 사라졌다. 삭제 확인창의 '노트는 남습니다'가 사실이 되게 한다.
 */
export async function deleteFolder(id: string): Promise<void> {
  const supabase = createClient()
  const userId = await getUserId()

  const { data: folder, error: findErr } = await supabase
    .from('folders').select('id, path').eq('id', id).eq('user_id', userId).maybeSingle()
  if (findErr) throw findErr
  if (!folder) return
  const path = folder.path as string

  // 1) 노트를 먼저 미분류로 (실패하면 폴더는 그대로 둔다 — 노트가 고아가 되지 않게)
  const notes = (await notesInFolders(userId)).filter(n => inFolder(n.folder as string, path))
  const now = Date.now()
  for (const n of notes) {
    const base = String(n.file_path ?? '').split('/').pop() || `${n.id}.md`
    const { error } = await supabase.from('notes')
      .update({ folder: null, file_path: `Notes/${base}`, updated_at: now })
      .eq('id', n.id as string).eq('user_id', userId)
    if (error) throw error
  }

  // 2) 자기 자신 + 하위 폴더 삭제 (깊은 것부터)
  const { data: all, error: listErr } = await supabase
    .from('folders').select('id, path').eq('user_id', userId)
  if (listErr) throw listErr
  const doomed = (all ?? [])
    .filter(f => f.path === path || String(f.path).startsWith(path + '/'))
    .sort((x, y) => String(y.path).length - String(x.path).length)
  for (const f of doomed) {
    const { error } = await supabase.from('folders').delete().eq('id', f.id as string).eq('user_id', userId)
    if (error) throw error
  }
}

/**
 * 폴더 이름 변경 — 하위 폴더 경로와 그 안 노트의 folder/file_path 까지 함께.
 *
 * 예전엔 노트를 안 고쳐서 이름을 바꾸면 안의 노트가 전부 사라져 보였고, 같은
 * 이름의 형제 폴더가 있으면 하위 폴더만 바뀐 채 중간에 실패해 트리가 반쯤
 * 바뀐 상태로 남았다. 이제 충돌은 먼저 확인하고, 실패는 숨기지 않는다.
 */
export async function renameFolder(id: string, newName: string): Promise<Folder | undefined> {
  const supabase = createClient()
  const userId = await getUserId()
  const name = newName.trim().replace(/\//g, '-')
  if (!name) throw new Error('폴더 이름이 비어 있습니다')

  const { data: folder, error: findErr } = await supabase
    .from('folders').select('*').eq('id', id).eq('user_id', userId).maybeSingle()
  if (findErr) throw findErr
  if (!folder) return undefined

  const oldPath = folder.path as string
  const newPath = oldPath.includes('/')
    ? oldPath.substring(0, oldPath.lastIndexOf('/') + 1) + name
    : name
  if (newPath === oldPath) return rowToFolder(folder)

  const { data: clash } = await supabase
    .from('folders').select('id').eq('user_id', userId).eq('path', newPath).maybeSingle()
  if (clash) throw new Error(`같은 위치에 '${name}' 폴더가 이미 있습니다`)

  // 자기 자신 먼저 → 하위 폴더 (얕은 것부터)
  const { data, error } = await supabase
    .from('folders').update({ name, path: newPath }).eq('id', id).eq('user_id', userId).select().single()
  if (error) throw error

  const { data: allFolders, error: listErr } = await supabase
    .from('folders').select('id, path').eq('user_id', userId)
  if (listErr) throw listErr
  for (const f of allFolders ?? []) {
    const p = f.path as string
    if (!p.startsWith(oldPath + '/')) continue
    const { error: e } = await supabase.from('folders')
      .update({ path: newPath + p.slice(oldPath.length) }).eq('id', f.id as string).eq('user_id', userId)
    if (e) throw e
  }

  // 노트 따라가기
  const notes = (await notesInFolders(userId)).filter(n => inFolder(n.folder as string, oldPath))
  const now = Date.now()
  for (const n of notes) {
    const nf = n.folder as string
    const newFolder = newPath + nf.slice(oldPath.length)
    const base = String(n.file_path ?? '').split('/').pop() || `${n.id}.md`
    const { error: e } = await supabase.from('notes')
      .update({ folder: newFolder, file_path: `Notes/${newFolder}/${base}`, updated_at: now })
      .eq('id', n.id as string).eq('user_id', userId)
    if (e) throw e
  }

  return rowToFolder(data)
}

export async function getNotesByFolder(folderPath: string): Promise<Note[]> {
  const supabase = createClient()
  const userId = await getUserId()
  const { data } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', userId)
    .eq('folder', folderPath)
  return (data ?? []).map(rowToNote)
}

// ── PARA 기본 폴더 초기화 ────────────────────────────────────────────────────

const DEFAULT_FOLDERS = ['Projects', 'Areas', 'Resources', 'Archive'] as const
const UNIQUE_VIOLATION = '23505'

// 동시 호출(StrictMode 이중 마운트, 빠른 리렌더) 직렬화 — 두 실행이 동시에
// "폴더 없음"을 보고 각각 seed 하는 경쟁 상태를 막는다.
let ensureInFlight: Promise<Folder[]> | null = null

/**
 * PARA 기본 폴더를 보장하고, 같은 path의 중복 행을 정리한 뒤 전체 폴더 목록을 반환한다.
 *
 * 규칙:
 *  - 폴더 조회가 실패하면 throw. 빈 목록으로 간주해 seed 하지 않는다.
 *  - 폴더가 하나도 없고(=최초 실행) 이 기기에서 seed 한 적이 없을 때만 생성한다.
 *  - 같은 path 행이 여러 개면 하나만 남긴다.
 */
export async function ensureDefaultFolders(): Promise<Folder[]> {
  if (!ensureInFlight) {
    ensureInFlight = runEnsureDefaultFolders().finally(() => { ensureInFlight = null })
  }
  return ensureInFlight
}

async function runEnsureDefaultFolders(): Promise<Folder[]> {
  const userId = await getUserId()
  let folders = await getFolders()   // 실패 시 throw → seed 로 넘어가지 않음

  const removed = await dedupeFoldersByPath(folders)
  if (removed > 0) folders = await getFolders()

  if (folders.length === 0 && !hasSeededDefaults(userId)) {
    for (const name of DEFAULT_FOLDERS) await createFolderIfAbsent(name)
    markSeededDefaults(userId)
    folders = await getFolders()
  } else if (folders.length > 0) {
    markSeededDefaults(userId)
  }

  return folders
}

/** 이미 있으면 조용히 넘어가는 루트 폴더 생성 (unique 인덱스가 있으면 DB가 최종 방어) */
async function createFolderIfAbsent(name: string): Promise<void> {
  const supabase = createClient()
  const userId = await getUserId()
  const { error } = await supabase
    .from('folders')
    .insert({ id: uuidv4(), user_id: userId, name, parent_id: null, path: name })
  if (error && error.code !== UNIQUE_VIOLATION) throw error
}

/**
 * 같은 path를 가진 폴더 행을 하나로 합친다. 삭제한 행의 수를 반환.
 * 노트는 folder(path) 문자열로 연결되므로 중복 행 제거로 잃는 노트는 없고,
 * 하위 폴더만 살아남는 행으로 다시 연결해 주면 된다.
 */
async function dedupeFoldersByPath(folders: Folder[]): Promise<number> {
  const byPath = new Map<string, Folder[]>()
  for (const f of folders) {
    const rows = byPath.get(f.path)
    if (rows) rows.push(f)
    else byPath.set(f.path, [f])
  }

  const supabase = createClient()
  let removed = 0

  for (const [path, rows] of byPath) {
    if (rows.length < 2) continue
    // id 정렬로 결정적 선택 — 어느 기기에서 실행해도 같은 행이 살아남는다
    const sorted = [...rows].sort((a, b) => a.id.localeCompare(b.id))
    const keep = sorted[0]
    const dropIds = sorted.slice(1).map((f) => f.id)

    const { error: reparentError } = await supabase
      .from('folders')
      .update({ parent_id: keep.id })
      .in('parent_id', dropIds)
    if (reparentError) throw reparentError

    const { error: deleteError } = await supabase.from('folders').delete().in('id', dropIds)
    if (deleteError) throw deleteError

    removed += dropIds.length
    console.warn(`[folders] '${path}' 중복 ${dropIds.length}건 정리`)
  }

  return removed
}

// ── seed 여부 기록 (기기 로컬) ────────────────────────────────────────────────
// 사용자가 기본 폴더를 일부러 다 지웠을 때 다음 실행에서 되살아나지 않게 한다.

function seedKey(userId: string) {
  return `noteplan:default-folders-seeded:${userId}`
}

function hasSeededDefaults(userId: string): boolean {
  try {
    return localStorage.getItem(seedKey(userId)) === '1'
  } catch {
    return false
  }
}

function markSeededDefaults(userId: string): void {
  try {
    localStorage.setItem(seedKey(userId), '1')
  } catch {
    // private mode 등 — 무시
  }
}
