import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toJamo } from '@/lib/text/hangul'

test('한글을 치는 도중의 모든 상태가 완성형의 자모 접두어가 된다', () => {
  const full = toJamo('이연주')
  for (const typing of ['ㅇ', '이', '잉', '이여', '이연', '이연ㅈ', '이연주']) {
    assert.ok(full.startsWith(toJamo(typing)), typing)
  }
})

test('겹받침·겹모음은 치는 순서대로 나눈다', () => {
  assert.ok(toJamo('닭').startsWith(toJamo('달')))
  assert.ok(toJamo('과').startsWith(toJamo('고')))
  assert.ok(toJamo('ㄺ') === toJamo('ㄹ') + 'ㄱ')
})

test('한글이 아닌 글자와 분해형(NFD)', () => {
  assert.equal(toJamo('crng/abc-1'), 'crng/abc-1')
  assert.equal(toJamo('crng/이'), 'crng/ㅇㅣ')
  assert.equal(toJamo('이연주'.normalize('NFD')), toJamo('이연주'))
})
