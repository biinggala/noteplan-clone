import {
  readFileSync, writeFileSync, mkdirSync, existsSync, chmodSync, renameSync,
  openSync, writeSync, closeSync, statSync, unlinkSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * 앱(Next.js)의 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 와 동일한 값.
 * anon key는 이미 모든 사용자의 브라우저 번들에 공개되어 있다 — 이 키 자체는
 * 비밀이 아니고, 실제 보안 경계는 Postgres RLS(`auth.uid() = user_id`)다.
 * 그래서 소스에 그대로 박아둬도 된다(친구가 이 저장소를 그대로 clone해서
 * 자기 계정으로 로그인만 하면 되도록 하려는 목적).
 */
const DEFAULT_SUPABASE_URL = 'https://wkixhqeifuxxttkcpwty.supabase.co'
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndraXhocWVpZnV4eHR0a2Nwd3R5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxODEwNDYsImV4cCI6MjA5Mjc1NzA0Nn0.FHyRSJzCqJPWrHBaw7RPgM5skLOm34yeUgYk0I4vtOM'

/**
 * 테스트에서 가짜 Supabase를 붙이기 위한 오버라이드. 비밀이 아닌 값들이고,
 * 환경변수를 세팅할 수 있는 사람은 이미 이 프로세스를 통제하므로 권한 상승은
 * 아니다. (다만 남이 준 env를 그대로 쓰면 토큰이 그쪽으로 간다 — SECURITY.md)
 */
const SUPABASE_URL = process.env.SUPABASE_URL ?? DEFAULT_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? DEFAULT_SUPABASE_ANON_KEY

// 테스트는 NOTEPLAN_MCP_HOME 으로 다른 폴더를 쓴다 (실제 로그인 파일을 건드리지 않게)
const SESSION_DIR = process.env.NOTEPLAN_MCP_HOME ?? join(homedir(), '.noteplan-mcp')
const SESSION_PATH = join(SESSION_DIR, 'session.json')
const LOCK_PATH = join(SESSION_DIR, 'refresh.lock')

interface StoredSession {
  refresh_token: string
  /** 아직 유효한 access token — 있으면 굳이 refresh하지 않는다 (아래 주석 참고) */
  access_token?: string
  /** access token 만료 시각 (초 단위 epoch) */
  expires_at?: number
  email?: string
}

export function saveSession(
  refresh_token: string,
  email?: string,
  access_token?: string,
  expires_at?: number,
): void {
  mkdirSync(SESSION_DIR, { recursive: true })
  // 임시 파일에 다 쓴 뒤 이름만 바꾼다 — 다른 프로세스가 반쯤 쓰인 파일을 읽고
  // '세션 없음'으로 착각하는 일이 없게 (rename 은 같은 폴더 안에서 원자적이다)
  const tmp = `${SESSION_PATH}.${process.pid}.tmp`
  writeFileSync(
    tmp,
    JSON.stringify({ refresh_token, access_token, expires_at, email } satisfies StoredSession, null, 2),
    { mode: 0o600 },
  )
  chmodSync(tmp, 0o600)
  renameSync(tmp, SESSION_PATH)
}

export function readStoredSession(): StoredSession | null {
  return loadSession()
}

function loadSession(): StoredSession | null {
  if (!existsSync(SESSION_PATH)) return null
  try {
    return JSON.parse(readFileSync(SESSION_PATH, 'utf8'))
  } catch {
    return null
  }
}

/** 로그인 흐름(login.ts)에서만 쓴다 — PKCE code_verifier를 잠깐 들고 있을 곳이 필요한데,
 *  이 프로세스는 로그인 한 번 하고 끝나므로 메모리 저장으로 충분하다. */
export function createBareClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', persistSession: false, autoRefreshToken: false },
  })
}

export interface AuthedClient {
  db: SupabaseClient
  /** 로컬 서버에선 getter — 다시 로그인하면 재시작 없이 바뀐 세션을 따라간다 */
  readonly userId: string
  email?: string
}

/*
 * ── 로컬(stdio) 서버의 로그인 토큰 관리 ─────────────────────────────────────
 *
 * 왜 이렇게 복잡한가: Supabase 는 refresh 할 때마다 refresh_token 을 새로 주고 옛것을
 * 폐기한다(로테이션). 그리고 '이미 폐기된 토큰'으로 다시 refresh 하면 도용으로 보고
 * 그 로그인 전체를 끊는다 → "Invalid Refresh Token: Refresh Token Not Found".
 *
 * 그런데 이 서버는 동시에 여러 개가 뜬다 — Claude 데스크톱, 데스크톱의 공유 풀
 * (Cowork·Code 용), Claude Code 세션마다 하나씩. 예전 코드는
 *   ① 시작할 때 한 번만 로그인하고 토큰을 메모리에 들고 있었다 → 1시간 뒤 access
 *      token 이 만료되면 그 프로세스는 아무것도 못 했다.
 *   ② 시작이 겹치면 각자 같은 refresh_token 으로 refresh 했다 → 하나만 성공하고
 *      나머지가 '폐기된 토큰 재사용'이 되어 로그인이 통째로 날아갔다.
 * 이게 "툭하면 끊긴다"의 정체였다.
 *
 * 지금 규칙:
 *   - 진실은 파일(session.json) 하나. refresh 직전에는 반드시 파일을 다시 읽는다.
 *     메모리에 든 refresh_token 으로는 절대 refresh 하지 않는다.
 *   - refresh 는 잠금 파일을 잡은 프로세스 하나만 한다. 잠금을 잡은 뒤 파일을 다시
 *     읽어서, 그 사이 누가 이미 갱신했으면 그 토큰을 그냥 쓴다.
 *   - DB 클라이언트는 요청마다 이 함수로 토큰을 받는다(accessToken 옵션) → 오래
 *     켜 둔 프로세스도 만료 직전에 알아서 갱신된다.
 */

const MARGIN_SEC = 90          // 만료 90초 전부터는 갱신 대상으로 본다
const LOCK_STALE_MS = 30_000   // 갱신 도중 죽은 프로세스가 남긴 잠금은 30초 뒤 치운다
const LOCK_WAIT_MS = 20_000

const nowSec = () => Math.floor(Date.now() / 1000)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

function jwtClaims(token: string | undefined): { sub?: string; email?: string; exp?: number } {
  if (!token) return {}
  try {
    return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'))
  } catch {
    return {}
  }
}

interface Usable { token: string; exp: number }
let memo: Usable | null = null

function usable(stored: StoredSession | null): Usable | null {
  if (!stored?.access_token) return null
  const exp = stored.expires_at ?? jwtClaims(stored.access_token).exp ?? 0
  return exp > nowSec() + MARGIN_SEC ? { token: stored.access_token, exp } : null
}

function remember(u: Usable): string {
  memo = u
  return u.token
}

/**
 * 다시 로그인해야만 풀리는 오류. code 를 'ABORT_ERR' 로 둔 이유: DB 클라이언트(postgrest-js)는
 * 토큰을 못 받으면 네트워크 오류로 보고 1·2·4초 간격으로 세 번 더 시도한다 — 도구 하나 부를
 * 때마다 7초씩 기다린 뒤에야 안내가 나왔다. 'ABORT_ERR' 는 재시도하지 않고 바로 돌려준다.
 * (일시적인 네트워크 오류는 이걸 붙이지 않는다 — 그건 재시도가 맞다)
 */
function loginRequired(message: string): Error {
  return Object.assign(new Error(message), { name: '로그인 필요', code: 'ABORT_ERR' })
}

function noSessionError(): Error {
  return loginRequired(
    '로그인 정보가 없습니다. 먼저 `npm run login` 을 실행해 브라우저에서 ' +
    '(앱과 같은 계정으로) Google 로그인을 완료하세요.',
  )
}

async function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  mkdirSync(SESSION_DIR, { recursive: true })
  const deadline = Date.now() + LOCK_WAIT_MS
  for (;;) {
    try {
      const fd = openSync(LOCK_PATH, 'wx')     // 이미 있으면 실패 → 다른 프로세스가 갱신 중
      writeSync(fd, String(process.pid))
      closeSync(fd)
      break
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      try {
        if (Date.now() - statSync(LOCK_PATH).mtimeMs > LOCK_STALE_MS) { unlinkSync(LOCK_PATH); continue }
      } catch { continue }                     // 그 사이 풀렸으면 바로 다시 시도
      if (Date.now() > deadline) {
        throw new Error('다른 noteplan-mcp 프로세스가 로그인 갱신을 붙잡고 있습니다. 잠시 후 다시 시도하세요.')
      }
      await sleep(100 + Math.random() * 150)
    }
  }
  try {
    return await fn()
  } finally {
    try { unlinkSync(LOCK_PATH) } catch { /* 이미 치워졌으면 그만 */ }
  }
}

/** 지금 쓸 수 있는 access token. 필요하면 (프로세스들 사이에서 한 번만) 갱신한다. */
export async function getFreshAccessToken(): Promise<string> {
  if (memo && memo.exp > nowSec() + MARGIN_SEC) return memo.token
  const fromFile = usable(loadSession())        // 다른 프로세스가 이미 갱신해 뒀을 수 있다
  if (fromFile) return remember(fromFile)

  return withRefreshLock(async () => {
    const stored = loadSession()                // 잠금을 잡은 '뒤' 다시 읽는다
    if (!stored?.refresh_token) throw noSessionError()
    const again = usable(stored)
    if (again) return remember(again)

    const auth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data, error } = await auth.auth.refreshSession({ refresh_token: stored.refresh_token })
    if (error || !data.session) {
      memo = null
      // 서버가 응답은 했는데 거절한 경우(4xx)만 '다시 로그인' — 연결 자체가 안 된 건 일시적일 수 있다
      const status = (error as { status?: number } | null)?.status ?? 0
      const msg = `로그인 세션이 만료되었거나 취소된 것 같습니다 (${error?.message ?? '세션 없음'}). ` +
        '`npm run login` 을 다시 실행하세요. (Claude 를 다시 켤 필요는 없습니다)'
      throw status >= 400 && status < 500 || !error ? loginRequired(msg) : new Error(msg)
    }
    const s = data.session
    saveSession(s.refresh_token, s.user.email ?? stored.email, s.access_token, s.expires_at)
    return remember({ token: s.access_token, exp: s.expires_at ?? jwtClaims(s.access_token).exp ?? 0 })
  })
}

/**
 * 로컬(stdio) 서버용 클라이언트. 로그인이 깨져 있어도 예외를 던지지 않는다 — 서버는 뜨고,
 * 도구를 부르면 그때 무엇을 하라는 안내가 나간다. (supabase-js 가 만들 때 Realtime 용으로
 * 토큰을 한 번 달라고 하는데, 실패하면 경고만 찍고 넘어간다)
 * service_role 키를 안 쓰므로 모든 쿼리는 RLS 로 이 사용자 자신의 행에만 묶인다.
 */
export function createLocalClient(): AuthedClient {
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    accessToken: getFreshAccessToken,
  })
  return {
    db,
    // 파일의 세션을 기준으로 — 다시 로그인하면 바로 따라간다
    get userId() {
      return jwtClaims(loadSession()?.access_token).sub ?? jwtClaims(memo?.token).sub ?? ''
    },
    get email() {
      return loadSession()?.email
    },
  }
}

/** 예전 이름 (enroll.ts 등). 세션이 살아 있는지 확인까지 한다. */
export async function getAuthedClient(): Promise<AuthedClient> {
  await getFreshAccessToken()
  return createLocalClient()
}

export { SUPABASE_URL, SUPABASE_ANON_KEY }
