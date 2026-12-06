/**
 * 사이드바 공용 선 아이콘.
 *
 * 왜 한곳에 모았나: 예전엔 파일마다 svg 를 따로 그려서 굵기(1.5·1.7·2.5)와
 * 모양(채운 하늘색 폴더, 줄 그은 문서)이 제각각이었다. 한 세트로 맞춰야
 * 사이드바가 차분해 보인다 — 24 격자, 선 1.6, 끝 둥글게, 색은 currentColor
 * (색은 부르는 쪽이 CSS 변수로 정한다. 아이콘이 색을 갖고 있으면 테마를 못 따라간다).
 */

type IconProps = { size?: number; className?: string; strokeWidth?: number }

function Svg({ size = 16, className, strokeWidth = 1.6, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      className={`flex-shrink-0 ${className ?? ''}`} aria-hidden
    >
      {children}
    </svg>
  )
}

export function FolderIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M20 19a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 4.4A2 2 0 0 0 7.9 3.5H4a2 2 0 0 0-2 2V17a2 2 0 0 0 2 2Z" />
    </Svg>
  )
}

export function FolderOpenIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m6 14 1.5-2.9A2 2 0 0 1 9.2 10H20a2 2 0 0 1 1.9 2.5l-1.5 6a2 2 0 0 1-2 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.7.9l.8 1.2a2 2 0 0 0 1.7.9H18a2 2 0 0 1 2 2v2" />
    </Svg>
  )
}

/** 문서 — 줄 없이 접힌 모서리만. 작은 크기에서 줄이 뭉개져 지저분해 보였다. */
export function FileIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M14.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7.5Z" />
      <path d="M14 2.5v4a1.5 1.5 0 0 0 1.5 1.5h4" />
    </Svg>
  )
}

export function CalendarIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="4.5" width="18" height="17" rx="2.5" />
      <path d="M8 2.5v4M16 2.5v4M3 10h18" />
    </Svg>
  )
}

/** 주·월 — 날짜 하나가 아니라 '기간'이라는 걸 아래 가로줄로 구분 */
export function CalendarRangeIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="4.5" width="18" height="17" rx="2.5" />
      <path d="M8 2.5v4M16 2.5v4M3 10h18M7.5 15h9" />
    </Svg>
  )
}

export function SearchIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20.5 20.5-4.5-4.5" />
    </Svg>
  )
}

export function PenIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 20h9" />
      <path d="M16.4 3.6a2.1 2.1 0 0 1 3 3L7.4 18.6a2 2 0 0 1-.9.5l-2.9.9.9-2.9a2 2 0 0 1 .5-.9Z" />
    </Svg>
  )
}

export function ImportIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m17 8-5-5-5 5M12 3v12" />
    </Svg>
  )
}

export function LogOutIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </Svg>
  )
}

export function ChevronRightIcon(p: IconProps) {
  return (
    <Svg strokeWidth={2} {...p}>
      <path d="m9 18 6-6-6-6" />
    </Svg>
  )
}

/** 고르는 목록(select) 오른쪽 표시 — 맥의 팝업 버튼처럼 위·아래 화살표 */
export function ChevronUpDownIcon(p: IconProps) {
  return (
    <Svg strokeWidth={2} {...p}>
      <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />
    </Svg>
  )
}
