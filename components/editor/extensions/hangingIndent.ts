import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { RangeSetBuilder, StateEffect } from '@codemirror/state'

// 리스트/태스크 줄(- [ ] / - / * / + / 1.)이 줄바꿈될 때, 이어지는 줄을
// 본문 글자 시작 위치에 맞춰 들여쓴다(hanging indent).
//
// 예전엔 '들여쓰기 글자 수 + 마커 글자 수'를 ch 단위로 어림했는데, 본문 글꼴
// (Pretendard)은 고정폭이 아니라 맞지 않았다. ch 는 '0' 의 폭인데 공백은 그 1/4
// 남짓이라, 들여쓴 줄일수록 둘째 줄이 첫 줄 글자보다 한참 오른쪽으로 밀렸다.
// 같은 이유로 공백 두 칸 들여쓰기는 화면에서 몇 px 밖에 안 돼 눈에 띄지 않았다.
//
// 그래서
//  - 앞 들여쓰기(공백·탭)는 폭이 정해진 빈 위젯으로 보여준다. 한 단계(공백 2칸)
//    = 1.75em. 글꼴과 상관없이 단계가 또렷하고, 폭을 계산으로 정확히 안다.
//    문서 내용은 그대로라 복사·저장·Backspace(단계 단위로 지움)는 평소와 같다.
//  - 마커('- ', '1. ', 체크박스 위젯) 폭은 실제로 그려진 것을 재서 쓴다.
//    마커 종류는 몇 가지뿐이라 한 번 잰 값은 캐시한다.

const LIST_RE = /^([ \t]*)(- \[.\] |[-*+] |\d+\. )/
/** 공백 한 칸의 화면 폭. 한 단계(indentUnit 공백 2칸) = 1.75em */
const EM_PER_COL = 0.875

/** 앞 공백의 칸 수 (탭은 다음 tabSize 배수까지) */
function columns(ws: string, tabSize: number): number {
  let n = 0
  for (const ch of ws) n = ch === '\t' ? n + tabSize - (n % tabSize) : n + 1
  return n
}

class IndentWidget extends WidgetType {
  constructor(readonly cols: number) { super() }
  eq(other: IndentWidget) { return other.cols === this.cols }
  toDOM() {
    const el = document.createElement('span')
    el.className = 'cm-list-indent'
    // text-indent 는 상속되므로 위젯 안에서는 끈다
    el.style.cssText = `display:inline-block;width:${this.cols * EM_PER_COL}em;text-indent:0;`
    return el
  }
  // 클릭은 에디터가 받아 줄 앞/마커 앞에 커서를 둔다
  ignoreEvent() { return false }
}

/** 새로 잰 마커 폭이 있으니 장식을 다시 만들라는 신호 */
const remeasured = StateEffect.define<null>()

interface Missing { key: string; markerFrom: number; contentFrom: number }

class HangingIndentPlugin {
  decorations: DecorationSet
  /** 마커 문자열 → 그려진 폭(px). 글꼴이 바뀌면 비운다 */
  private widths = new Map<string, number>()
  private charWidth: number
  private destroyed = false
  /** 마지막 build 에서 폭을 몰랐던 마커들 */
  private missing: Missing[] = []

  constructor(view: EditorView) {
    this.charWidth = view.defaultCharacterWidth
    this.decorations = this.build(view)
    // 플러그인 생성 중에 requestMeasure 하면 에디터 초기화가 그 요청을 버린다
    queueMicrotask(() => { if (!this.destroyed) this.measure(view) })
  }

  destroy() { this.destroyed = true }

  update(u: ViewUpdate) {
    let rebuild = u.docChanged || u.viewportChanged
      || u.transactions.some(tr => tr.effects.some(e => e.is(remeasured)))
    // 글꼴이 늦게 로드되거나 바뀌면 잰 폭이 낡는다
    if (u.geometryChanged && u.view.defaultCharacterWidth !== this.charWidth) {
      this.charWidth = u.view.defaultCharacterWidth
      this.widths.clear()
      rebuild = true
    }
    if (rebuild) {
      this.decorations = this.build(u.view)
      this.measure(u.view)
    }
  }

  private build(view: EditorView): DecorationSet {
    const builder = new RangeSetBuilder<Decoration>()
    const tabSize = view.state.tabSize
    const missing: Missing[] = []
    for (const { from, to } of view.visibleRanges) {
      let pos = from
      while (pos <= to) {
        const line = view.state.doc.lineAt(pos)
        const m = LIST_RE.exec(line.text)
        if (m) {
          const indent = m[1], marker = m[2]
          const markerFrom = line.from + indent.length
          const contentFrom = markerFrom + marker.length
          let px = this.widths.get(marker)
          if (px == null) {
            // 재기 전까지는 어림값 (한 프레임 안에 실제 값으로 바뀐다).
            // 본문이 있는 줄이어야 본문 첫 글자 위치로 잴 수 있다.
            px = Math.min(marker.length, 3) * this.charWidth
            if (contentFrom < line.to) missing.push({ key: marker, markerFrom, contentFrom })
          }
          const em = columns(indent, tabSize) * EM_PER_COL
          const w = `calc(${em}em + ${px}px)`
          builder.add(line.from, line.from, Decoration.line({
            attributes: { style: `padding-left:${w};text-indent:calc(-1 * (${w}));` },
          }))
          if (indent) {
            builder.add(line.from, markerFrom, Decoration.replace({
              widget: new IndentWidget(columns(indent, tabSize)),
            }))
          }
        }
        pos = line.to + 1
      }
    }
    this.missing = missing
    return builder.finish()
  }

  private measure(view: EditorView) {
    const missing = this.missing
    if (!missing.length) return
    const doc = view.state.doc
    view.requestMeasure({
      // 같은 key 면 아직 안 돈 요청을 이번 것으로 바꾼다 (한 프레임에 한 번만 잰다)
      key: this,
      read: (v) => {
        const found = new Map<string, number>()
        // 그새 문서가 바뀌었으면 위치가 어긋난다 — 다음 build 가 다시 요청한다
        if (v.state.doc !== doc) return found
        for (const { key, markerFrom, contentFrom } of missing) {
          if (found.has(key) || this.widths.has(key)) continue
          // 마커 앞 ~ 본문 첫 글자 앞. 체크박스 위젯의 margin 까지 들어간다.
          const a = v.coordsAtPos(markerFrom, 1)
          const b = v.coordsAtPos(contentFrom, 1)
          // 같은 화면 줄이어야 한다 (위젯은 세로 가운데 정렬이라 top 이 1~2px 다를 수 있음)
          if (!a || !b || Math.abs((a.top + a.bottom) - (b.top + b.bottom)) / 2 > 6) continue
          const w = b.left - a.left
          if (w > 0) found.set(key, w)
        }
        return found
      },
      write: (found, v) => {
        if (!found.size || this.destroyed) return
        for (const [k, w] of found) this.widths.set(k, w)
        // 측정 단계 안에서는 dispatch 할 수 없다 → 바로 뒤 마이크로태스크에서
        // (같은 프레임이라 화면에는 어림값이 거의 보이지 않는다)
        queueMicrotask(() => { if (!this.destroyed) v.dispatch({ effects: remeasured.of(null) }) })
      },
    })
  }
}

export function hangingIndentExtension() {
  return ViewPlugin.fromClass(HangingIndentPlugin, { decorations: (v) => v.decorations })
}
