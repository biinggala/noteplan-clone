import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractTags, extractMentions, extractBacklinks, extractSupersedes,
  renameWikiLinks, normalizeKey, parseTasks,
} from '@/lib/parser/noteParser'

test('한글·계층 태그와 멘션', () => {
  assert.deepEqual(extractTags('오늘 #일기 와 #journal/travel 정리'), ['일기', 'journal/travel'])
  assert.deepEqual(extractMentions('@crng/이연주 와 회의'), ['crng/이연주'])
})

test('분해형(NFD) 한글 태그도 완성형으로 모은다', () => {
  assert.deepEqual(extractTags('#일기'.normalize('NFD')).map(normalizeKey), ['일기'])
})

test('색상 코드·숫자·URL 조각·이메일은 태그/멘션이 아니다', () => {
  assert.deepEqual(extractTags('색 #fff 와 #a1b2c3, 이슈 #123'), [])
  assert.deepEqual(extractTags('https://example.com/page#section'), [])
  assert.deepEqual(extractMentions('메일 me@example.com'), [])
})

test('코드·링크 안의 #, @ 는 무시', () => {
  assert.deepEqual(extractTags('`#notatag` 과 #yes\n```\n#include <x>\n```\n#after'), ['yes', 'after'])
  // 닫히지 않은 펜스는 문서 끝까지 코드 (CommonMark)
  assert.deepEqual(extractTags('#a\n```js\n#b'), ['a'])
  assert.deepEqual(extractTags('[링크 #아님](https://x.com/#frag) #진짜'), ['진짜'])
})

test('위키링크 추출과 이름 바꾸기', () => {
  assert.deepEqual(extractBacklinks('[[방향성]] 그리고 [[ 제텔카스텐 ]] 또 [[방향성]]'), ['방향성', '제텔카스텐'])
  assert.equal(renameWikiLinks('[[옛 이름]] 와 [[다른]]', '옛 이름', '새 이름'), '[[새 이름]] 와 [[다른]]')
  // 분해형·대소문자 차이는 무시하고 따라간다
  assert.equal(renameWikiLinks('[[Old 노트]]'.normalize('NFD'), 'old 노트', 'New'), '[[New]]')
})

test('supersedes:: 줄의 링크만 대체 선언으로 본다', () => {
  assert.deepEqual(extractSupersedes('supersedes:: [[옛 방향]] [[더 옛 방향]]\n본문 [[그냥 링크]]'), ['옛 방향', '더 옛 방향'])
  assert.deepEqual(extractSupersedes('본문 중 supersedes:: [[x]]'), [])
})

test('할 일 파싱 — 상태별', () => {
  const tasks = parseTasks('- [ ] 열린 일\n- [x] 끝난 일\n- [-] 취소\n그냥 줄', 'n1')
  assert.deepEqual(tasks.map(t => t.status), ['open', 'done', 'cancelled'])
})
