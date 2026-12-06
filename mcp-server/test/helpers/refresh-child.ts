/**
 * session-refresh.test.ts 가 여러 개를 '동시에' 띄우는 자식 프로세스.
 * Claude 데스크톱·공유 풀·Claude Code 세션이 noteplan-mcp 를 한꺼번에 시작하는 상황을 흉내 낸다.
 * 환경변수 SUPABASE_URL(가짜 서버) · NOTEPLAN_MCP_HOME(임시 폴더)을 받아 쓴다.
 */
import { createLocalClient } from '../../src/supabase.js'

const ctx = createLocalClient()
const { data, error } = await ctx.db.from('notes').select('id').eq('user_id', ctx.userId)
if (error) {
  console.log(JSON.stringify({ ok: false, error: error.message }))
} else {
  console.log(JSON.stringify({ ok: true, rows: data?.length ?? 0, userId: ctx.userId }))
}
