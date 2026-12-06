import { test } from 'node:test'
import assert from 'node:assert/strict'
import { merge3 } from '@/lib/text/merge3'

const B = 'a\nb\nc\nd'

test('한쪽만 바뀌면 그쪽을 따른다', () => {
  assert.deepEqual(merge3(B, B, 'a\nB\nc\nd'), { text: 'a\nB\nc\nd', conflict: false })
  assert.deepEqual(merge3(B, 'a\nB\nc\nd', B), { text: 'a\nB\nc\nd', conflict: false })
})

test('서로 다른 줄을 고치면 둘 다 살린다', () => {
  const r = merge3(B, 'A\nb\nc\nd', 'a\nb\nc\nD')
  assert.equal(r.text, 'A\nb\nc\nD')
  assert.equal(r.conflict, false)
})

test('양쪽이 같은 줄을 다르게 고치면 충돌로 알리고 내 것을 남긴다', () => {
  const r = merge3(B, 'a\nMINE\nc\nd', 'a\nTHEIRS\nc\nd')
  assert.equal(r.conflict, true)
  assert.ok(r.text.includes('MINE'))
})

test('양쪽이 똑같이 고친 건 충돌이 아니다', () => {
  assert.deepEqual(merge3(B, 'a\nX\nc\nd', 'a\nX\nc\nd'), { text: 'a\nX\nc\nd', conflict: false })
})

test('한쪽은 줄 추가, 다른 쪽은 다른 곳 수정', () => {
  const r = merge3(B, 'a\nb\nnew\nc\nd', 'a\nb\nc\nD')
  assert.equal(r.text, 'a\nb\nnew\nc\nD')
  assert.equal(r.conflict, false)
})
