export interface ThemeVars {
  // Layout
  '--bg-primary':    string
  '--bg-secondary':  string
  '--bg-tertiary':   string
  // Text
  '--text-primary':  string
  '--text-secondary':string
  '--text-muted':    string
  // UI chrome
  '--border':        string
  '--accent':        string
  // 강조색 위에 올리는 글자색 (버튼 글씨, 오늘 날짜 동그라미 안 숫자 등).
  // 예전엔 전부 흰색으로 박혀 있어서, 강조색이 밝은 테마(다크 모드의 먹색 = 크림색)에서는
  // 글씨가 배경에 묻혔다. 강조색과 한 쌍으로 테마마다 정한다.
  '--on-accent':     string
  '--sidebar-bg':    string
  // Interactive states (hover/active) — 사이드바·리스트·버튼 전반에서 사용.
  // 예전엔 컴포넌트마다 hover:bg-white/5 같은 걸 하드코딩해서 라이트 계열
  // 테마(Light, TE Field)에서 거의 안 보이는 문제가 있었음
  '--hover-bg':      string
  '--active-bg':     string
  // Scrollbar
  '--scrollbar-thumb':       string
  '--scrollbar-thumb-hover': string
  // CodeMirror headings
  '--cm-h1':   string
  '--cm-h2':   string
  '--cm-h3':   string
  // CodeMirror inline
  '--cm-strong':      string
  '--cm-em':          string
  '--cm-formatting':  string
  '--cm-code-bg':     string
  '--cm-code-fg':     string
  '--cm-activeline':  string
  '--cm-hr':          string
  // Editor font — 테마별로 다른 서체를 쓸 수 있게 필수 필드로 둠
  // (선택 필드로 두면 지정 안 한 테마로 전환 시 이전 테마의 inline 값이 안 지워지고 남는 버그가 생김)
  '--font-editor':    string
}

// 2.0: 한글과 라틴을 같은 서체로 — Pretendard(번들, SIL OFL)를 앞에 둔다.
// 맥에선 SF 와 거의 같은 인상이고, 윈도·리눅스·안드로이드에서도 한글이 고르게 나온다.
export const UI_FONT = '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Apple SD Gothic Neo", "Segoe UI", "Noto Sans KR", sans-serif'
const DEFAULT_FONT = UI_FONT

export interface Theme {
  id:     string
  name:   string
  dark:   boolean
  swatch: string   // preview circle color
  vars:   ThemeVars
}

export const THEMES: Theme[] = [
  {
    id: 'dark', name: 'Dark', dark: true, swatch: '#1a1a1a',
    vars: {
      '--bg-primary':    '#1a1a1a',
      '--bg-secondary':  '#222222',
      '--bg-tertiary':   '#2a2a2a',
      '--text-primary':  '#e8e8e8',
      '--text-secondary':'#aaaaaa',
      '--text-muted':    '#666666',
      '--border':                  'rgba(255,255,255,0.08)',
      // 기본 강조색은 앱 아이콘의 펜 글씨(먹)에서 왔다 — 다크에선 크림 종이색으로 뒤집는다.
      // 파란 기본값은 어느 앱에나 있는 색이라 이 앱의 인상이 없었다.
      '--accent':        '#ebe7e0',
      '--on-accent':     '#1a1a1a',
      '--sidebar-bg':    'rgba(30,30,30,0.85)',
      '--hover-bg':      'rgba(255,255,255,0.06)',
      '--active-bg':     'rgba(255,255,255,0.1)',
      '--scrollbar-thumb':       'rgba(255,255,255,0.15)',
      '--scrollbar-thumb-hover': 'rgba(255,255,255,0.25)',
      '--cm-h1':  '#f0f0f0',
      '--cm-h2':  '#e8e8e8',
      '--cm-h3':  '#e0e0e0',
      '--cm-strong':     '#f0f0f0',
      '--cm-em':         '#d4d4d4',
      '--cm-formatting': '#555555',
      '--cm-code-bg':    'rgba(255,255,255,0.08)',
      '--cm-code-fg':    '#e2b96f',
      '--cm-activeline': 'rgba(255,255,255,0.025)',
      '--cm-hr':         'rgba(255,255,255,0.15)',
      '--font-editor':   DEFAULT_FONT,
    },
  },
  {
    id: 'light', name: 'Light', dark: false, swatch: '#f5f5f4',
    vars: {
      '--bg-primary':    '#f5f5f4',
      '--bg-secondary':  '#ffffff',
      '--bg-tertiary':   '#e8e8e6',
      '--text-primary':  '#1c1c1e',
      '--text-secondary':'#555555',
      '--text-muted':    '#999999',
      '--border':                  'rgba(0,0,0,0.09)',
      '--accent':        '#2b2825',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(245,245,244,0.92)',
      '--hover-bg':      'rgba(0,0,0,0.045)',
      '--active-bg':     'rgba(0,0,0,0.08)',
      '--scrollbar-thumb':       'rgba(0,0,0,0.15)',
      '--scrollbar-thumb-hover': 'rgba(0,0,0,0.25)',
      '--cm-h1':  '#111111',
      '--cm-h2':  '#222222',
      '--cm-h3':  '#333333',
      '--cm-strong':     '#111111',
      '--cm-em':         '#333333',
      '--cm-formatting': '#cccccc',
      '--cm-code-bg':    'rgba(0,0,0,0.06)',
      '--cm-code-fg':    '#c2410c',
      '--cm-activeline': 'rgba(0,0,0,0.04)',
      '--cm-hr':         'rgba(0,0,0,0.12)',
      '--font-editor':   DEFAULT_FONT,
    },
  },
  {
    id: 'catppuccin', name: 'Catppuccin', dark: true, swatch: '#1e1e2e',
    vars: {
      '--bg-primary':    '#1e1e2e',
      '--bg-secondary':  '#181825',
      '--bg-tertiary':   '#313244',
      '--text-primary':  '#cdd6f4',
      '--text-secondary':'#bac2de',
      '--text-muted':    '#6c7086',
      '--border':                  'rgba(205,214,244,0.1)',
      '--accent':        '#89b4fa',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(30,30,46,0.9)',
      '--hover-bg':      'rgba(205,214,244,0.06)',
      '--active-bg':     'rgba(205,214,244,0.1)',
      '--scrollbar-thumb':       'rgba(205,214,244,0.15)',
      '--scrollbar-thumb-hover': 'rgba(205,214,244,0.25)',
      '--cm-h1':  '#cba6f7',
      '--cm-h2':  '#b4befe',
      '--cm-h3':  '#89dceb',
      '--cm-strong':     '#f38ba8',
      '--cm-em':         '#fab387',
      '--cm-formatting': '#45475a',
      '--cm-code-bg':    'rgba(49,50,68,0.8)',
      '--cm-code-fg':    '#a6e3a1',
      '--cm-activeline': 'rgba(205,214,244,0.04)',
      '--cm-hr':         'rgba(205,214,244,0.1)',
      '--font-editor':   DEFAULT_FONT,
    },
  },
  {
    id: 'nord', name: 'Nord', dark: true, swatch: '#2e3440',
    vars: {
      '--bg-primary':    '#2e3440',
      '--bg-secondary':  '#252a33',
      '--bg-tertiary':   '#3b4252',
      '--text-primary':  '#eceff4',
      '--text-secondary':'#d8dee9',
      '--text-muted':    '#616e88',
      '--border':                  'rgba(216,222,233,0.1)',
      '--accent':        '#88c0d0',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(46,52,64,0.9)',
      '--hover-bg':      'rgba(216,222,233,0.06)',
      '--active-bg':     'rgba(216,222,233,0.1)',
      '--scrollbar-thumb':       'rgba(216,222,233,0.15)',
      '--scrollbar-thumb-hover': 'rgba(216,222,233,0.25)',
      '--cm-h1':  '#88c0d0',
      '--cm-h2':  '#81a1c1',
      '--cm-h3':  '#5e81ac',
      '--cm-strong':     '#eceff4',
      '--cm-em':         '#d8dee9',
      '--cm-formatting': '#4c566a',
      '--cm-code-bg':    'rgba(59,66,82,0.8)',
      '--cm-code-fg':    '#ebcb8b',
      '--cm-activeline': 'rgba(216,222,233,0.04)',
      '--cm-hr':         'rgba(216,222,233,0.1)',
      '--font-editor':   DEFAULT_FONT,
    },
  },
  {
    id: 'dracula', name: 'Dracula', dark: true, swatch: '#282a36',
    vars: {
      '--bg-primary':    '#282a36',
      '--bg-secondary':  '#21222c',
      '--bg-tertiary':   '#343746',
      '--text-primary':  '#f8f8f2',
      '--text-secondary':'#abb2bf',
      '--text-muted':    '#6272a4',
      '--border':                  'rgba(248,248,242,0.1)',
      '--accent':        '#bd93f9',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(40,42,54,0.9)',
      '--hover-bg':      'rgba(248,248,242,0.06)',
      '--active-bg':     'rgba(248,248,242,0.1)',
      '--scrollbar-thumb':       'rgba(248,248,242,0.15)',
      '--scrollbar-thumb-hover': 'rgba(248,248,242,0.25)',
      '--cm-h1':  '#ff79c6',
      '--cm-h2':  '#bd93f9',
      '--cm-h3':  '#8be9fd',
      '--cm-strong':     '#ffb86c',
      '--cm-em':         '#f1fa8c',
      '--cm-formatting': '#44475a',
      '--cm-code-bg':    'rgba(52,55,70,0.8)',
      '--cm-code-fg':    '#50fa7b',
      '--cm-activeline': 'rgba(248,248,242,0.04)',
      '--cm-hr':         'rgba(248,248,242,0.1)',
      '--font-editor':   DEFAULT_FONT,
    },
  },
  {
    id: 'rosepine', name: 'Rosé Pine', dark: true, swatch: '#191724',
    vars: {
      '--bg-primary':    '#191724',
      '--bg-secondary':  '#1f1d2e',
      '--bg-tertiary':   '#26233a',
      '--text-primary':  '#e0def4',
      '--text-secondary':'#908caa',
      '--text-muted':    '#6e6a86',
      '--border':                  'rgba(224,222,244,0.1)',
      '--accent':        '#c4a7e7',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(25,23,36,0.9)',
      '--hover-bg':      'rgba(224,222,244,0.06)',
      '--active-bg':     'rgba(224,222,244,0.1)',
      '--scrollbar-thumb':       'rgba(224,222,244,0.15)',
      '--scrollbar-thumb-hover': 'rgba(224,222,244,0.25)',
      '--cm-h1':  '#eb6f92',
      '--cm-h2':  '#c4a7e7',
      '--cm-h3':  '#9ccfd8',
      '--cm-strong':     '#ebbcba',
      '--cm-em':         '#f6c177',
      '--cm-formatting': '#393552',
      '--cm-code-bg':    'rgba(38,35,58,0.8)',
      '--cm-code-fg':    '#9ccfd8',
      '--cm-activeline': 'rgba(224,222,244,0.04)',
      '--cm-hr':         'rgba(224,222,244,0.1)',
      '--font-editor':   DEFAULT_FONT,
    },
  },
  {
    id: 'solarized-dark', name: 'Solarized', dark: true, swatch: '#002b36',
    vars: {
      '--bg-primary':    '#002b36',
      '--bg-secondary':  '#073642',
      '--bg-tertiary':   '#0a4455',
      '--text-primary':  '#839496',
      '--text-secondary':'#657b83',
      '--text-muted':    '#586e75',
      '--border':                  'rgba(131,148,150,0.15)',
      '--accent':        '#268bd2',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(0,43,54,0.9)',
      '--hover-bg':      'rgba(131,148,150,0.08)',
      '--active-bg':     'rgba(131,148,150,0.14)',
      '--scrollbar-thumb':       'rgba(131,148,150,0.2)',
      '--scrollbar-thumb-hover': 'rgba(131,148,150,0.35)',
      '--cm-h1':  '#cb4b16',
      '--cm-h2':  '#b58900',
      '--cm-h3':  '#859900',
      '--cm-strong':     '#93a1a1',
      '--cm-em':         '#eee8d5',
      '--cm-formatting': '#2a5a68',
      '--cm-code-bg':    'rgba(7,54,66,0.8)',
      '--cm-code-fg':    '#2aa198',
      '--cm-activeline': 'rgba(131,148,150,0.06)',
      '--cm-hr':         'rgba(131,148,150,0.2)',
      '--font-editor':   DEFAULT_FONT,
    },
  },
  {
    // Teenage Engineering(OP-1 Field) 오마주 — 따뜻한 오프화이트 바디 + 시그니처 오렌지 포인트,
    // 모노스페이스 서체로 하드웨어스러운 기술적 무드
    id: 'te-field', name: 'TE Field', dark: false, swatch: '#FF4B00',
    vars: {
      '--bg-primary':    '#EDECE6',
      '--bg-secondary':  '#F5F4EF',
      '--bg-tertiary':   '#DEDCD1',
      '--text-primary':  '#14130F',
      '--text-secondary':'#47453C',
      '--text-muted':    '#8C8A7D',
      '--border':                  'rgba(20,19,15,0.14)',
      '--accent':        '#FF4B00',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(237,236,230,0.94)',
      // 중립 회색 대신 브랜드 오렌지를 옅게 써서 hover/active가 "TE답게" 도드라지게 함
      '--hover-bg':      'rgba(255,75,0,0.07)',
      '--active-bg':     'rgba(255,75,0,0.13)',
      '--scrollbar-thumb':       'rgba(20,19,15,0.18)',
      '--scrollbar-thumb-hover': 'rgba(20,19,15,0.3)',
      '--cm-h1':  '#FF4B00',
      '--cm-h2':  '#14130F',
      '--cm-h3':  '#47453C',
      '--cm-strong':     '#14130F',
      '--cm-em':         '#47453C',
      '--cm-formatting': '#B7B4A4',
      '--cm-code-bg':    'rgba(20,19,15,0.07)',
      '--cm-code-fg':    '#B34700',
      '--cm-activeline': 'rgba(255,75,0,0.05)',
      '--cm-hr':         'rgba(20,19,15,0.16)',
      '--font-editor':   'Menlo, Consolas, "SF Mono", "IBM Plex Mono", "Pretendard Variable", monospace',
    },
  },
  {
    // "Work OS" 스타일 대시보드 레퍼런스 오마주 — 웜 아이보리 배경 + 굵은 블랙 타이포 +
    // 비비드 레드 포인트(오늘/강조만 레드, 나머지는 철저히 흑백에 가깝게)
    id: 'ivory', name: 'Ivory', dark: false, swatch: '#FF3B30',
    vars: {
      '--bg-primary':    '#EFECE4',
      '--bg-secondary':  '#F8F6F0',
      '--bg-tertiary':   '#E3DFD3',
      '--text-primary':  '#0A0A08',
      '--text-secondary':'#4A4842',
      '--text-muted':    '#8B887D',
      '--border':                  'rgba(10,10,8,0.1)',
      '--accent':        '#FF3B30',
      '--on-accent':     '#ffffff',
      '--sidebar-bg':    'rgba(239,236,228,0.94)',
      // hover는 중립(흑백 위주 UI 유지), active/선택 상태만 레드로 포인트
      '--hover-bg':      'rgba(10,10,8,0.045)',
      '--active-bg':     'rgba(255,59,48,0.1)',
      '--scrollbar-thumb':       'rgba(10,10,8,0.16)',
      '--scrollbar-thumb-hover': 'rgba(10,10,8,0.28)',
      '--cm-h1':  '#FF3B30',
      '--cm-h2':  '#0A0A08',
      '--cm-h3':  '#4A4842',
      '--cm-strong':     '#0A0A08',
      '--cm-em':         '#4A4842',
      '--cm-formatting': '#B8B4A6',
      '--cm-code-bg':    'rgba(10,10,8,0.06)',
      '--cm-code-fg':    '#B3241B',
      '--cm-activeline': 'rgba(255,59,48,0.04)',
      '--cm-hr':         'rgba(10,10,8,0.14)',
      '--font-editor':   '"Inter", "Pretendard Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    },
  },
]

/** 'system' = 기기 설정(라이트/다크)을 따라 Light ↔ Dark 를 자동으로 고른다 */
export const SYSTEM_THEME_ID = 'system'
export const DEFAULT_THEME_ID = SYSTEM_THEME_ID

export function resolveThemeId(id: string, prefersDark: boolean): string {
  return id === SYSTEM_THEME_ID ? (prefersDark ? 'dark' : 'light') : id
}
export function getTheme(id: string): Theme {
  return THEMES.find(t => t.id === id) ?? THEMES[0]
}
