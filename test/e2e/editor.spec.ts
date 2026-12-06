import { test, expect, type Page } from '@playwright/test'

/**
 * 에디터 WebKit E2E — app/e2e/editor/page.dev.tsx 를 띄워 검사한다.
 *
 * 한계: Playwright 는 macOS 한글 IME(조합 이벤트)를 그대로 흉내 내지 못한다.
 * 그래서 '치는 도중의 글자 상태'(잉 → 이여 …)를 지우고 다시 넣는 식으로 재현한다.
 * 실제 IME 조합 중 동작은 맥 앱에서 직접 확인해야 한다.
 */

async function open(page: Page, doc: string) {
  await page.goto(`/e2e/editor?doc=${encodeURIComponent(doc)}`)
  await page.locator('.cm-content').waitFor()
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
}

const content = (page: Page) => page.locator('#e2e-content').textContent()
const options = (page: Page) => page.locator('.cm-tooltip-autocomplete li')

/** 목록에서 고르기. CodeMirror 는 목록이 막 바뀐 직후(75ms)의 Enter 를 '줄바꿈'으로
 *  본다(실수로 고르는 것 방지) — 사람 손보다 빠른 테스트는 그만큼 기다렸다 누른다. */
async function accept(page: Page) {
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
}

test.describe('자동완성', () => {
  test("'@' 만 쳐도 바로 뜨고, 한글을 치는 도중에도 후보가 유지된다", async ({ page }) => {
    await open(page, '회의 ')
    await page.keyboard.type('@')
    await expect(options(page).first()).toBeVisible()
    await expect(options(page).filter({ hasText: '@crng' }).first()).toBeVisible()

    // '이연주' 를 두벌식으로 칠 때 화면에 보이는 중간 상태들
    let prev = ''
    for (const state of ['ㅇ', '이', '잉', '이여', '이연', '이연ㅈ', '이연주']) {
      for (let i = 0; i < prev.length; i++) await page.keyboard.press('Backspace')
      await page.keyboard.insertText(state)
      prev = state
      await expect(options(page).filter({ hasText: '@이연주' }).first(), `@${state}`).toBeVisible()
    }

    await accept(page)
    expect(await content(page)).toBe('회의 @이연주')
  })

  test('IME 조합 중(글자를 선택 영역으로 보고하는 맥 WebKit 방식)에도 목록이 지금 치는 글자 기준으로 유지된다', async ({ page }) => {
    // 맥 앱에서 실제로 난 문제: 조합 중인 글자가 네모 칸(선택 영역)으로 잡히면
    // CodeMirror 가 'select' 트랜잭션을 내보내 목록이 닫혔고, 조합을 끝내야 떴다.
    // 조합 이벤트 + DOM 변경 + 선택 영역을 브라우저가 하듯 차례로 일으켜 재현한다.
    await open(page, '회의 ')
    await page.keyboard.type('@')
    await expect(options(page).first()).toBeVisible()

    const seen = await page.evaluate(async () => {
      const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
      const content = document.querySelector('.cm-content') as HTMLElement
      const labels = () => [...document.querySelectorAll('.cm-tooltip-autocomplete li')]
        .map(l => (l.querySelector('.cm-completionLabel')?.textContent ?? l.textContent ?? ''))
      const sel = window.getSelection()!
      const anchor = sel.anchorNode!
      let node: Text
      let off = sel.anchorOffset
      if (anchor.nodeType === Node.TEXT_NODE) node = anchor as Text
      else {
        node = document.createTextNode('')
        anchor.appendChild(node)
        off = 0
      }
      content.dispatchEvent(new CompositionEvent('compositionstart', { data: '', bubbles: true }))
      const out: Record<string, string[]> = {}
      let prev = ''
      for (const s of ['ㅇ', '이', '잉', '이여', '이연']) {
        content.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertCompositionText', data: s, isComposing: true, bubbles: true, cancelable: true }))
        node.replaceData(off, prev.length, s)
        sel.collapse(node, off + s.length)
        content.dispatchEvent(new CompositionEvent('compositionupdate', { data: s, bubbles: true }))
        content.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: s, isComposing: true, bubbles: true }))
        await sleep(20)
        // 조합 중인 마지막 글자를 선택 영역으로 보고
        sel.setBaseAndExtent(node, off + s.length - 1, node, off + s.length)
        document.dispatchEvent(new Event('selectionchange'))
        await sleep(250)
        out[s] = labels()
        prev = s
      }
      content.dispatchEvent(new CompositionEvent('compositionend', { data: prev, bubbles: true }))
      return out
    })

    for (const [state, labels] of Object.entries(seen)) {
      expect(labels, `조합 중 '@${state}'`).toContain('@이연주')
    }
    // 한 글자씩 늦지 않는다: 'ㅇ' 를 친 순간 이미 'ㅇ' 와 안 맞는 '@crng' 는 빠져 있어야 한다
    expect(seen['ㅇ']).not.toContain('@crng')
  })

  test("줄 맨 앞 '#' 은 머리말이라 목록을 띄우지 않는다, 문장 중간 '#' 은 띄운다", async ({ page }) => {
    await open(page, '')
    await page.keyboard.type('#')
    await page.waitForTimeout(400)
    await expect(options(page)).toHaveCount(0)
    await page.keyboard.type(' 제목\n오늘 #')
    await expect(options(page).filter({ hasText: '#journal/travel' })).toBeVisible()
  })

  test('[[ 노트 링크 — 한글 중간 상태에서도 후보, 선택하면 [[제목]]', async ({ page }) => {
    await open(page, '')
    await page.keyboard.type('[[')
    await page.keyboard.insertText('방햐')   // '방향' 을 치는 도중
    await expect(options(page).filter({ hasText: '방향성' })).toBeVisible()
    await accept(page)
    expect(await content(page)).toContain('[[방향성]]')
  })
})

test('한글 입력이 그대로 저장 내용에 반영된다', async ({ page }) => {
  await open(page, '')
  await page.keyboard.insertText('안녕하세요 한글 입력')
  expect(await content(page)).toBe('안녕하세요 한글 입력')
})

test('체크박스를 누르면 완료로 바뀐다', async ({ page }) => {
  await open(page, '- [ ] 할 일')
  await page.getByRole('checkbox').first().click()
  await expect.poll(() => content(page)).toBe('- [x] 할 일')
})

test('목록 들여쓰기: 안쪽 단계가 또렷이 들어가고, 줄바꿈된 둘째 줄이 첫 글자에 맞는다', async ({ page }) => {
  const long = '아주 긴 항목 '.repeat(30).trim()
  await open(page, `- 바깥 항목\n  - ${long}`)
  await page.keyboard.press('ControlOrMeta+Home')   // 커서를 검사할 줄 밖으로 (마커가 보이는 줄은 모양이 다르다)

  const m = await page.evaluate(() => {
    // 줄 안에서 본문 텍스트가 그려진 위치들을 '화면 줄' 단위로 모은다
    function rows(line: Element, needle: string) {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
      let node: Text | null = null
      while (walker.nextNode()) {
        const t = walker.currentNode as Text
        if (t.data.includes(needle)) { node = t; break }
      }
      if (!node) return null
      // 마커('- ') 뒤의 공백도 이 텍스트 노드에 들어 있으므로 첫 글자부터 잰다
      const r = document.createRange()
      r.setStart(node, node.data.search(/\S/))
      r.setEnd(node, node.data.length)
      const rects = [...r.getClientRects()].filter(x => x.width > 0)
      const byTop = new Map<number, number>()
      for (const x of rects) {
        const top = Math.round(x.top)
        byTop.set(top, Math.min(byTop.get(top) ?? Infinity, x.left))
      }
      return [...byTop.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1])
    }
    const lines = document.querySelectorAll('.cm-line')
    return { outer: rows(lines[0], '바깥 항목'), inner: rows(lines[1], '아주 긴') }
  })

  expect(m.outer).not.toBeNull()
  expect(m.inner).not.toBeNull()
  const inner = m.inner!
  expect(inner.length, '긴 항목이 여러 줄로 감겨야 검사가 된다').toBeGreaterThan(1)
  // 둘째 화면 줄이 첫 글자와 같은 x 에서 시작
  expect(Math.abs(inner[1] - inner[0])).toBeLessThan(2)
  // 안쪽 단계는 바깥보다 눈에 띄게(16px 이상) 들어가 있다
  expect(inner[0] - m.outer![0]).toBeGreaterThan(16)
})

test('6점 핸들로 줄을 끌어 순서를 바꾼다', async ({ page }) => {
  // 핸들은 HTML5 드래그가 아니라 pointer 이벤트로 끈다 (WKWebView 에서 HTML5 DnD 가
  // 안 돼서 lib/dnd/pointerLineDrag.ts 로 바꿨다). 그래서 사람처럼 누르고·조금씩
  // 움직이고·놓는 순서로 재현한다.
  await open(page, '첫째\n둘째\n셋째')
  const lines = page.locator('.cm-line')
  await lines.nth(0).hover()
  const handle = page.locator('.cm-drag-handle--on').first()
  await expect(handle).toBeVisible()
  const from = (await handle.boundingBox())!
  const to = (await lines.nth(2).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + 20, to.y + to.height * 0.75, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => content(page)).not.toBe('첫째\n둘째\n셋째')
  const after = (await content(page))!.split('\n')
  expect([...after].sort()).toEqual(['둘째', '셋째', '첫째'].sort())
  expect(after[0]).toBe('둘째')
})
