/**
 * 로컬 서버 여러 개가 같은 로그인 파일을 나눠 쓸 때 로그인이 날아가지 않는지.
 *
 * 실제로 난 일: Claude 데스크톱 + 공유 풀 + Claude Code 가 noteplan-mcp 를 동시에 띄우면
 * 각자 같은 refresh_token 으로 refresh 해서, 하나만 성공하고 나머지는 '폐기된 토큰 재사용'
 * 으로 처리돼 로그인 전체가 끊겼다 ("Refresh Token Not Found").
 * 가짜 Supabase 는 실제처럼 로테이션을 엄격하게 한다 — 옛 refresh_token 은 두 번 못 쓴다.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { emptyState, fakeJwt, startFakeSupabase } from './fake-supabase.js'

const run = promisify(execFile)
const USER = '11111111-1111-1111-1111-111111111111'
const TSX = join(import.meta.dirname, '..', 'node_modules', '.bin', 'tsx')
const CHILD = join(import.meta.dirname, 'helpers', 'refresh-child.ts')

async function setup(accessTtl: number) {
  const state = emptyState()
  state.users.set(USER, { id: USER, email: 'me@example.com' })
  state.refreshTokens.set('refresh-0', USER)
  state.notes.push({ id: 'n1', user_id: USER, type: 'project', title: '노트', content: '', date: null, folder: null, file_path: 'Notes/노트.md' } as never)
  const fake = await startFakeSupabase(state)
  const home = mkdtempSync(join(tmpdir(), 'npmcp-'))
  const access = fakeJwt(USER, 'me@example.com', accessTtl)
  writeFileSync(join(home, 'session.json'), JSON.stringify({
    refresh_token: 'refresh-0', access_token: access,
    expires_at: Math.floor(Date.now() / 1000) + accessTtl, email: 'me@example.com',
  }))
  const env = { ...process.env, SUPABASE_URL: fake.url, NOTEPLAN_MCP_HOME: home }
  const child = async () => JSON.parse((await run(TSX, [CHILD], { env })).stdout.trim().split('\n').pop()!)
  return { state, fake, home, child, cleanup: async () => { await fake.close(); rmSync(home, { recursive: true, force: true }) } }
}

test('만료된 토큰으로 6개가 동시에 시작해도 refresh 는 한 번만, 모두 성공', async () => {
  const t = await setup(-10)            // 이미 만료된 access token
  try {
    const results = await Promise.all(Array.from({ length: 6 }, () => t.child()))
    for (const r of results) assert.deepEqual(r, { ok: true, rows: 1, userId: USER })
    assert.equal(t.state.rotations, 1, '여러 프로세스가 각자 refresh 하면 로테이션이 여러 번 일어난다')
    // 파일에는 마지막(유효한) refresh_token 이 남아 있어야 다음 시작도 산다
    const saved = JSON.parse(readFileSync(join(t.home, 'session.json'), 'utf8'))
    assert.equal(saved.refresh_token, 'refresh-' + USER + '-1')
  } finally { await t.cleanup() }
})

test('access token 이 살아 있으면 refresh 하지 않는다', async () => {
  const t = await setup(3600)
  try {
    const results = await Promise.all(Array.from({ length: 3 }, () => t.child()))
    for (const r of results) assert.equal(r.ok, true)
    assert.equal(t.state.rotations, 0)
  } finally { await t.cleanup() }
})

test('로그인이 죽어 있으면 서버는 죽지 않고, 다시 로그인하라는 안내가 나온다', async () => {
  const t = await setup(-10)
  t.state.refreshTokens.clear()           // 서버 쪽에서 세션이 폐기된 상태
  try {
    const r = await t.child()
    assert.equal(r.ok, false)
    assert.match(r.error, /npm run login/)
  } finally { await t.cleanup() }
})
