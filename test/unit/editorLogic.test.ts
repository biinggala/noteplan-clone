import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { CompletionContext } from '@codemirror/autocomplete'
import { tagMentionCompletionSource } from '@/components/editor/extensions/tagMentionComplete'
import { rankLinkTargets } from '@/lib/parser/linkRanking'
import { shiftListLines } from '@/lib/text/orderedList'
import type { LinkTarget } from '@/lib/db/noteRepository'

const facets = {
  tags: [
    { value: '일기', uses: 40, children: 0 },
    { value: 'journal/travel', uses: 47, children: 0 },
    { value: 'journal', uses: 0, isPrefix: true, children: 1 },
  ],
  mentions: [
    { value: 'crng', uses: 0, isPrefix: true, children: 2 },
    { value: 'crng/이연주', uses: 12, children: 0 },
    { value: 'crng/정세운', uses: 3, children: 0 },
    { value: '이연주', uses: 5, children: 0 },
  ],
}
const source = tagMentionCompletionSource(() => facets)

function complete(doc: string, explicit = false): string[] | null {
  const state = EditorState.create({ doc, selection: { anchor: doc.length } })
  const r = source(new CompletionContext(state, doc.length, explicit)) as { options: { label: string }[] } | null
  return r ? r.options.map(o => o.label) : null
}

test('한글을 치는 도중에도 후보가 끊기지 않는다', () => {
  for (const typing of ['ㅇ', '이', '잉', '이여', '이연', '이연ㅈ', '이연주']) {
    const got = complete(`회의 @${typing}`)
    assert.ok(got?.includes('@이연주'), `@${typing} → ${JSON.stringify(got)}`)
  }
  assert.ok(complete('@crng/ㅈ')?.includes('@crng/정세운'))
})

test("'@' / 문장 중간 '#' 만 쳐도 바로 뜬다, 줄 맨 앞 '#' 은 머리말이라 기다린다", () => {
  assert.ok(complete('회의 @')?.includes('@crng'))
  assert.ok(complete('오늘 #')?.length)
  assert.ok(complete('- #')?.length)
  assert.equal(complete('#'), null)
  assert.equal(complete('  #'), null)
  assert.ok(complete('#', true)?.length)   // Ctrl+Space 로 부르면 뜬다
})

test('계층: 슬래시 뒤는 그 아래만, 이메일·URL 조각은 트리거 아님', () => {
  assert.deepEqual(complete('@crng/'), ['@crng/이연주', '@crng/정세운'])
  assert.equal(complete('me@cr'), null)
  assert.equal(complete('https://x.com/a#jo'), null)
})

test('[[ 노트 링크도 한글을 치는 도중에 후보를 잃지 않는다', () => {
  const targets = [{ id: '1', title: '방향성', type: 'project', updatedAt: 0, inbound: 0 }] as LinkTarget[]
  for (const typing of ['ㅂ', '바', '방', '방ㅎ', '방햐', '방향', '방향ㅅ', '방향서']) {
    assert.equal(rankLinkTargets(targets, typing).length, 1, typing)
  }
  assert.equal(rankLinkTargets(targets, '방향성').length, 1)
  assert.equal(rankLinkTargets(targets, '다른').length, 0)
})

test('번호 목록 Tab: 안쪽 단계는 1부터, Shift+Tab 은 바깥 번호를 잇는다', () => {
  const opts = { unit: '  ', tabSize: 4 }
  const lines = ['1. a', '2. b', '3. c']
  assert.deepEqual(shiftListLines(lines, 1, 1, 1, opts), ['1. a', '  1. b', '2. c'])
  assert.deepEqual(shiftListLines(['1. a', '  1. b', '2. c'], 1, 1, -1, opts), ['1. a', '2. b', '3. c'])
  assert.equal(shiftListLines(['- a', '- b'], 1, 1, 1, opts), null)   // 번호 목록이 아니면 일반 들여쓰기에 맡김
})
