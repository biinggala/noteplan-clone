import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classifyTaskLine, toggleTaskLine, parseTaskOutline, splitTimePrefix } from '@/lib/parser/taskOutline'
import { parseTimeBlockLines, formatTimeRange } from '@/lib/parser/timeBlockParser'
import { insertUnderTasks } from '@/lib/parser/insertTask'
import { hasOpenTask, hasNoteContent } from '@/lib/stores/taskDotStore'

test('할 일 줄 판별 — 마커별, 들여쓰기·타임블록 접두사 포함', () => {
  assert.equal(classifyTaskLine('- [ ] a')?.type, 'open')
  assert.equal(classifyTaskLine('  - [x] a')?.type, 'done')
  assert.equal(classifyTaskLine('- [-] a')?.type, 'cancelled')
  assert.equal(classifyTaskLine('- [>] a')?.type, 'scheduled')
  assert.equal(classifyTaskLine('* a')?.type, 'open')
  assert.equal(classifyTaskLine('+ a')?.type, 'checklist')
  assert.equal(classifyTaskLine('9:00 AM - 10:00 AM * 회의')?.type, 'open')
  assert.equal(classifyTaskLine('- 그냥 목록'), null)
})

test('토글은 타임블록 접두사를 지킨다', () => {
  assert.equal(toggleTaskLine('9:00 AM - 10:00 AM * 회의', 'open'), '9:00 AM - 10:00 AM - [x] 회의')
  assert.equal(toggleTaskLine('  - [x] a', 'done'), '  - [ ] a')
  assert.equal(toggleTaskLine('- [-] a', 'cancelled'), null)
  assert.deepEqual(splitTimePrefix('그냥'), { prefix: '', text: '그냥' })
})

test('할 일 목차는 할 일이 있는 머리말만', () => {
  const s = parseTaskOutline('# 날짜\n## Tasks\n- [ ] a\n## Notes\n- 메모')
  assert.deepEqual(s.map(x => x.header), ['Tasks'])
})

test('타임블록 파싱 — 새 형식·옛 형식·자정 넘김', () => {
  const [a, b, c] = parseTimeBlockLines('- [ ] 2:30 PM - 3:00 PM 회의\n9:00 AM - 10:30 AM 집중\n11:30 PM - 12:30 AM 야간')
  assert.deepEqual([a.startHour, a.startMinute, a.duration, a.content, a.linePrefix], [14, 30, 30, '회의', '- [ ] '])
  assert.deepEqual([b.startHour, b.duration, b.content], [9, 90, '집중'])
  assert.equal(c.duration, 60)
  assert.equal(formatTimeRange(14, 30, 30), '2:30 PM - 3:00 PM')
  assert.equal(formatTimeRange(23, 30, 60), '11:30 PM - 12:30 AM')
})

test('할 일 추가는 ## Tasks 구역 끝(빈 줄 앞)에', () => {
  assert.equal(
    insertUnderTasks('# d\n## Tasks\n- [ ] a\n\n## Notes\nx', '- [ ] b'),
    '# d\n## Tasks\n- [ ] a\n- [ ] b\n\n## Notes\nx',
  )
  assert.equal(insertUnderTasks('그냥 노트\n\n', '- [ ] b'), '그냥 노트\n- [ ] b\n')
})

test('미완료 할 일 점: 들여쓴 할 일, * 할 일, 타임블록 할 일도 센다', () => {
  assert.equal(hasOpenTask('- [ ] a'), true)
  assert.equal(hasOpenTask('## Tasks\n  - [ ] 하위 할 일'), true)
  assert.equal(hasOpenTask('* NotePlan 식 할 일'), true)
  assert.equal(hasOpenTask('9:00 AM - 10:00 AM * 회의'), true)
  assert.equal(hasOpenTask('- [x] 끝\n- [-] 취소\n- 목록'), false)
})

test('쓴 내용 점: 템플릿·빈 마커는 안 쓴 날', () => {
  assert.equal(hasNoteContent('# 2026-12-06\n## Tasks\n- [ ] \n## Notes\n- '), false)
  assert.equal(hasNoteContent('# 2026-12-06\n## Notes\n오늘 한 일'), true)
  assert.equal(hasNoteContent('* '), false)
})
