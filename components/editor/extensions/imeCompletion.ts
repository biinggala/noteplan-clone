import { EditorState, Transaction, type Extension } from '@codemirror/state'
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view'
import { completionStatus, startCompletion, type CompletionContext } from '@codemirror/autocomplete'

/**
 * 맥 앱(WKWebView)에서 한글을 '조합하는 동안' 자동완성 목록이 안 뜨던 문제.
 *
 * 증상: '@이연' 을 치는 동안엔 아무것도 안 뜨고, 방향키 등으로 조합을 끝내야
 * 그제서야 목록이 떴다. 크롬은 EditContext 로 입력을 받아 이 일이 없다.
 *
 * 원인: macOS WebKit 의 한글 IME 는 조합 중인 글자를 '선택 영역'(커서 대신 보이는
 * 네모 칸)으로 보고한다. CodeMirror 는 글자가 바뀐 직후 이 선택 변화를 별도의
 * 'select' 트랜잭션으로 내보내고, 자동완성은 이것을 '사용자가 커서를 딴 데로
 * 옮겼다'로 보고 목록을 닫는다. 키를 칠 때마다 이게 반복되니 조합 내내 목록이
 * 없다. (CodeMirror 도 이걸 알아서 조합이 끝나면 다시 띄운다 — 그게 "한 번 더
 * 눌러야 뜬다"로 보였다.)
 *
 * 처리:
 *  1) 조합 중 DOM 에서 온 'select' 트랜잭션은 '입력'으로 표시를 바꿔 목록을 닫지 않게 한다.
 *     클릭(select.pointer)·키보드 이동은 그대로 둔다.
 *  2) 그래도 목록이 닫혀 있으면(다른 원인) 조합 중 글자가 바뀔 때 다시 연다 — 안전망.
 *  3) 자동완성은 '선택 영역의 시작'을 커서 위치로 넘기는데, 조합 중엔 그게 지금 치는
 *     글자 '앞'이라 목록이 한 글자씩 늦게 바뀌었다. 조합 중엔 선택의 끝을 쓴다(completionPos).
 * test/e2e/editor.spec.ts 의 'IME 조합 중' 테스트가 이 상황을 재현한다.
 */

// 지금 조합 중인 에디터 (조합은 한 번에 하나뿐). 필터는 view 를 모르므로 여기 둔다.
let composingView: EditorView | null = null

const compositionTracker = EditorView.domEventHandlers({
  compositionstart(_e, view) { composingView = view; return false },
  compositionend(_e, view) { if (composingView === view) composingView = null; return false },
  blur(_e, view) { if (composingView === view) composingView = null; return false },
})

const keepOpenWhileComposing = EditorState.transactionFilter.of(tr => {
  const view = composingView
  if (!view || !view.compositionStarted || view.state !== tr.startState) return tr
  if (tr.docChanged || !tr.selection || tr.annotation(Transaction.userEvent) !== 'select') return tr
  return {
    selection: tr.selection,
    effects: tr.effects,
    scrollIntoView: tr.scrollIntoView,
    annotations: Transaction.userEvent.of('input.type.compose'),
  }
})

/** 자동완성 소스가 쓸 커서 위치. 조합 중이면 조합 중인 글자의 끝(선택 영역의 끝). */
export function completionPos(ctx: CompletionContext): number {
  return ctx.view?.compositionStarted ? Math.max(ctx.pos, ctx.state.selection.main.to) : ctx.pos
}

// 자동완성이 붙는 자리: '#'·'@' 뒤, 아직 닫히지 않은 '[['
const TRIGGER_BEFORE = /(?:^|[\s([{"'])[#@][^\s#@]+$|\[\[[^\]]+$/

const reopenWhileComposing = ViewPlugin.fromClass(class {
  update(u: ViewUpdate) {
    if (!u.docChanged || !u.view.compositionStarted) return
    if (completionStatus(u.state) !== null) return
    const at = u.state.selection.main.to
    const line = u.state.doc.lineAt(at)
    if (!TRIGGER_BEFORE.test(line.text.slice(0, at - line.from))) return
    const view = u.view
    // 업데이트 도중에는 dispatch 할 수 없으므로 한 박자 뒤에
    setTimeout(() => {
      if (completionStatus(view.state) === null) startCompletion(view)
    }, 0)
  }
})

export function imeCompletionExtension(): Extension {
  return [compositionTracker, keepOpenWhileComposing, reopenWhileComposing]
}
