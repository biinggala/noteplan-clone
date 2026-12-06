import { EditorView } from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'

export const noteplanTheme = [
  EditorView.theme({
    '&': {
      height: '100%',
      fontSize: '15px',
      fontFamily: 'var(--font-editor)',
      background: 'transparent',
      color: 'var(--text-primary)',
    },
    '.cm-content': {
      padding: '32px 48px 32px 6px',
      maxWidth: '780px',
      // margin:auto 를 쓰면 flex 컨테이너(.cm-scroller) 안에서 본문이 남는 공간을
      // 전부 밀어내 gutter(드래그 핸들)가 창 맨 왼쪽에 떨어져 붙는다.
      // 대신 scroller에 justify-content:center 를 줘서 gutter+본문을 한 덩어리로
      // 가운데 정렬한다 — 핸들이 텍스트 바로 옆에 온다.
      margin: '0',
      caretColor: 'var(--accent)',
    },
    '.cm-line': {
      lineHeight: '1.8',
      padding: '1px 0',
    },
    '.cm-activeLine': {
      background: 'var(--cm-activeline)',
      borderRadius: '4px',
    },
    '.cm-cursor': {
      borderLeftColor: 'var(--accent)',
      borderLeftWidth: '2px',
    },
    '.cm-selectionBackground, ::selection': {
      background: 'color-mix(in srgb, var(--accent) 25%, transparent) !important',
    },
    '.cm-gutters': {
      background: 'transparent',
      border: 'none',
      color: 'var(--text-muted)',
      fontSize: '12px',
      paddingRight: '8px',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 8px 0 4px',
      minWidth: '36px',
    },
    '.cm-task-open':      { color: 'var(--text-primary)' },
    '.cm-task-done':      { color: 'var(--text-muted)', textDecoration: 'line-through' },
    '.cm-task-cancelled': { color: 'var(--text-muted)', opacity: '0.55', textDecoration: 'line-through' },
    '.cm-task-scheduled': { color: '#a78bfa' },
    '.cm-checklist':      { color: 'var(--text-primary)' },

    '.cm-tag':           { color: 'var(--accent)', fontWeight: '500' },
    '.cm-mention':       { color: '#a78bfa', fontWeight: '500' },
    '.cm-underline':     { textDecoration: 'underline', textUnderlineOffset: '2px' },
    '.cm-wikilink':      { color: '#34d399', textDecoration: 'underline', cursor: 'pointer' },
    '.cm-schedule-date': { color: '#f59e0b', fontSize: '0.85em', fontStyle: 'italic' },

    '.cm-formatting-heading':       { color: 'var(--cm-formatting) !important', fontWeight: '400 !important', fontSize: '1em !important' },
    '.cm-formatting-strong':        { color: 'var(--cm-formatting) !important' },
    '.cm-formatting-em':            { color: 'var(--cm-formatting) !important' },
    '.cm-formatting-strikethrough': { color: 'var(--cm-formatting) !important' },
    '.cm-formatting-code':          { color: 'var(--cm-formatting) !important' },
    '.cm-formatting-list':          { color: 'var(--cm-formatting) !important' },
    '.cm-formatting-link':          { color: 'var(--cm-formatting) !important' },
    '.cm-formatting-quote':         { color: 'var(--cm-formatting) !important' },

    '.cm-hr': { color: 'var(--cm-formatting)', letterSpacing: '4px' },

    // CodeMirror 기본 테마가 .cm-scroller 에 monospace 를 박아 둬서, 테마의
    // --font-editor 가 한 번도 적용되지 않고 본문이 늘 고정폭 글꼴로 나왔다.
    '.cm-scroller': { overflow: 'auto', justifyContent: 'center', fontFamily: 'var(--font-editor)' },

    // ── 모바일 (<768px) ─────────────────────────────────────────────────────
    // 데스크톱 값(15px, 좌우 6/48px + 드래그 거터)을 좁은 화면에 그대로 쓰면
    // 글자는 큰데 본문 폭은 좁아 한 줄에 몇 글자 들어가지 않는다.
    // 애플 '메모'(본문 17px SF Pro, 좌우 여백 ~20px)를 기준으로 글자를 줄이고
    // 좌우 여백을 20px로 맞춰 본문 폭을 넓힌다.
    '@media (max-width: 767px)': {
      '.cm-content': {
        fontSize: '14px',
        padding: '16px 20px',
        maxWidth: 'none',
      },
      // 드래그 핸들은 mousemove 로만 나타난다 → 터치에선 끝내 보이지 않는
      // 죽은 폭(거터 22px + 우측 여백 8px)이라 모바일에선 거터를 통째로 접는다.
      '.cm-gutters': { display: 'none' },
    },
    '&.cm-focused': { outline: 'none' },

    // ── 마크다운 표 ─────────────────────────────────────────────────────
    // 바깥 wrap은 +바/삭제버튼이 놓일 여백만 차지하고, 표의 가로 스크롤은
    // 안쪽 scroll이 맡는다 (스크롤 컨테이너는 넘치는 버튼을 잘라먹으므로).
    '.cm-md-table-wrap': {
      position: 'relative',
      margin: '10px 0',
      paddingRight: '14px',
      paddingBottom: '14px',
      cursor: 'text',
    },
    '.cm-md-table-scroll': {
      overflowX: 'auto',
      paddingTop: '13px',
      paddingLeft: '15px',
    },
    '.cm-md-table': {
      borderCollapse: 'collapse',
      width: '100%',
      fontSize: '0.95em',
      lineHeight: '1.5',
    },
    '.cm-md-table th, .cm-md-table td': {
      position: 'relative',
      border: '1px solid var(--border)',
      padding: '6px 10px',
      verticalAlign: 'top',
    },
    '.cm-md-table th': {
      fontWeight: '650',
      color: 'var(--text-primary)',
      backgroundColor: 'var(--cm-code-bg)',
    },
    '.cm-md-table td': { color: 'var(--text-secondary)' },
    '.cm-md-table tbody tr:hover td': { backgroundColor: 'var(--cm-activeline)' },

    // 셀은 그 자리에서 바로 편집되는 contentEditable
    '.cm-tcell': {
      outline: 'none',
      minHeight: '1.4em',
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
    },
    '.cm-tcell:focus': {
      boxShadow: 'inset 0 0 0 2px var(--accent)',
      borderRadius: '2px',
    },
    // 셀 안에서 렌더된 인라인 마크다운
    '.cm-tcell code': {
      fontFamily: '"SF Mono", Menlo, Monaco, "Cascadia Code", monospace',
      fontSize: '0.9em',
      background: 'var(--cm-code-bg)',
      borderRadius: '3px',
      padding: '1px 4px',
      color: 'var(--cm-code-fg)',
    },
    '.cm-tcell strong': { fontWeight: '700', color: 'var(--cm-strong)' },
    '.cm-tcell em':     { fontStyle: 'italic', color: 'var(--cm-em)' },
    '.cm-tcell s':      { color: 'var(--text-muted)' },
    '.cm-tcell a':      { color: 'var(--accent)', textDecoration: 'underline' },

    // 열 경계선 드래그로 너비 조절
    '.cm-tresize': {
      position: 'absolute',
      top: '0',
      right: '-3px',
      width: '7px',
      height: '100%',
      cursor: 'col-resize',
      zIndex: '2',
      userSelect: 'none',
    },
    '.cm-tresize::after': {
      content: '""',
      position: 'absolute',
      top: '0',
      left: '3px',
      width: '1px',
      height: '100%',
      background: 'var(--accent)',
      opacity: '0',
      transition: 'opacity 100ms ease',
    },
    '.cm-tresize:hover::after': { opacity: '1' },
    'body.cm-table-resizing': { cursor: 'col-resize', userSelect: 'none' },

    // 행/열 삭제 — 해당 행·열에 마우스를 올렸을 때만 여백에 나타난다
    '.cm-tdel': {
      position: 'absolute',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      font: 'inherit',
      fontSize: '11px',
      lineHeight: '1',
      padding: '0',
      cursor: 'pointer',
      color: 'var(--text-muted)',
      background: 'var(--bg-secondary)',
      border: '1px solid var(--border)',
      borderRadius: '3px',
      opacity: '0',
      transition: 'opacity 100ms ease',
    },
    '.cm-tdel:hover': { color: '#ef4444', borderColor: '#ef4444' },
    '.cm-tdel-col': { top: '-13px', left: '0', right: '0', height: '11px' },
    '.cm-tdel-row': { left: '-15px', top: '0', bottom: '0', width: '11px' },
    '.cm-md-table th:hover .cm-tdel-col': { opacity: '1' },
    '.cm-md-table tbody tr:hover .cm-tdel-row': { opacity: '1' },

    // 표 아래·오른쪽 + 바 (Notion 방식)
    '.cm-tadd': {
      position: 'absolute',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      font: 'inherit',
      fontSize: '12px',
      lineHeight: '1',
      padding: '0',
      cursor: 'pointer',
      color: 'var(--text-muted)',
      background: 'var(--cm-code-bg)',
      border: '1px solid var(--border)',
      borderRadius: '4px',
      opacity: '0',
      transition: 'opacity 120ms ease',
    },
    '.cm-tadd:hover': { color: 'var(--text-primary)', background: 'var(--cm-activeline)' },
    '.cm-tadd-row': { left: '15px', right: '14px', bottom: '0', height: '12px' },
    '.cm-tadd-col': { top: '13px', bottom: '14px', right: '0', width: '12px' },
    '.cm-md-table-wrap:hover .cm-tadd, .cm-md-table-wrap:focus-within .cm-tadd': { opacity: '1' },

    // ⚠️ 우클릭 승격 메뉴(.cm-promote-menu)는 여기 두면 안 된다.
    // EditorView.theme()은 셀렉터를 에디터 내부로 스코프하는데 그 메뉴는
    // document.body에 붙으므로 스타일이 하나도 안 먹는다 → globals.css에 있음.

    // ── [[ 자동완성 드롭다운 ────────────────────────────────────────────
    // CodeMirror 기본 스타일(흰 배경 + 시스템 폰트)이 테마와 전혀 안 맞아서 새로 입힘
    '.cm-tooltip.cm-tooltip-autocomplete': {
      backgroundColor: 'var(--bg-secondary)',
      border: '1px solid var(--border)',
      borderRadius: '10px',
      boxShadow: '0 12px 32px rgba(0,0,0,0.28)',
      overflow: 'hidden',
      padding: '4px',
      marginTop: '4px',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul': {
      fontFamily: 'var(--font-editor)',
      fontSize: '13px',
      maxHeight: '18em',
      margin: '0',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
      display: 'flex',
      alignItems: 'baseline',
      gap: '8px',
      padding: '6px 10px',
      borderRadius: '6px',
      lineHeight: '1.4',
      color: 'var(--text-primary)',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: 'color-mix(in srgb, var(--accent) 20%, transparent)',
      color: 'var(--accent)',
    },
    '.cm-completionLabel': { flex: '1 1 auto', minWidth: '0' },
    // 입력한 글자와 일치하는 부분 강조
    '.cm-completionMatchedText': {
      textDecoration: 'none',
      fontWeight: '700',
      color: 'var(--accent)',
    },
    'li[aria-selected] .cm-completionMatchedText': { color: 'inherit' },
    // 폴더 경로 / 피참조 수(↩N)
    '.cm-completionDetail': {
      flex: '0 0 auto',
      fontStyle: 'normal',
      fontSize: '11px',
      opacity: '0.6',
      maxWidth: '45%',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  }),

  syntaxHighlighting(
    HighlightStyle.define([
      { tag: tags.heading1, fontSize: '1.75em', fontWeight: '700', color: 'var(--cm-h1)', lineHeight: '1.3', letterSpacing: '-0.02em' },
      { tag: tags.heading2, fontSize: '1.35em', fontWeight: '650', color: 'var(--cm-h2)', letterSpacing: '-0.015em' },
      { tag: tags.heading3, fontSize: '1.15em', fontWeight: '600', color: 'var(--cm-h3)' },
      { tag: tags.heading4, fontSize: '1.05em', fontWeight: '600', color: 'var(--cm-h3)' },

      { tag: tags.strong,        fontWeight: '700', color: 'var(--cm-strong)' },
      { tag: tags.emphasis,      fontStyle: 'italic', color: 'var(--cm-em)' },
      { tag: tags.strikethrough, textDecoration: 'line-through', color: 'var(--text-muted)' },

      {
        tag: tags.monospace,
        fontFamily: '"SF Mono", Menlo, Monaco, "Cascadia Code", monospace',
        fontSize: '0.9em',
        background: 'var(--cm-code-bg)',
        borderRadius: '3px',
        padding: '1px 4px',
        color: 'var(--cm-code-fg)',
      },

      { tag: tags.link,              color: 'var(--accent)', textDecoration: 'underline' },
      { tag: tags.url,               color: 'var(--accent)', opacity: '0.7' },
      { tag: tags.quote,             color: 'var(--text-muted)', fontStyle: 'italic' },
      { tag: tags.contentSeparator,  color: 'var(--cm-formatting)' },
      { tag: tags.comment,           color: 'var(--text-muted)', fontStyle: 'italic' },
      { tag: tags.meta,              color: 'var(--cm-formatting)' },
      { tag: tags.processingInstruction, color: 'var(--cm-formatting)' },
    ])
  ),
]
