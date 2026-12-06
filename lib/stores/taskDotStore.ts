import { create } from 'zustand'
import { classifyTaskLine } from '@/lib/parser/taskOutline'

/**
 * 날짜별 미완료 태스크(- [ ])·작성한 내용 존재 여부를 캐시
 * - daily page: 노트 로드/변경 시 실시간 업데이트
 * - MiniCalendar: 월 단위 Supabase fetch로 초기 로드
 */
interface TaskDotStore {
  /** date(YYYY-MM-DD) → 미완료 태스크 있음? */
  taskDates: Record<string, boolean>
  /** date(YYYY-MM-DD) → 템플릿 말고 직접 쓴 내용이 있음? */
  noteDates: Record<string, boolean>
  setTaskDate:  (date: string, hasTasks: boolean) => void
  setTaskDates: (entries: Record<string, boolean>) => void
  setNoteDate:  (date: string, hasContent: boolean) => void
  setNoteDates: (entries: Record<string, boolean>) => void
}

export const useTaskDotStore = create<TaskDotStore>((set) => ({
  taskDates: {},
  noteDates: {},
  setTaskDate: (date, hasTasks) =>
    set(state => state.taskDates[date] === hasTasks ? state : ({ taskDates: { ...state.taskDates, [date]: hasTasks } })),
  setTaskDates: (entries) =>
    set(state => ({ taskDates: { ...state.taskDates, ...entries } })),
  // 타자마다 불리므로 값이 그대로면 상태를 바꾸지 않는다 (미니 캘린더가 다시 그려지지 않게)
  setNoteDate: (date, hasContent) =>
    set(state => state.noteDates[date] === hasContent ? state : ({ noteDates: { ...state.noteDates, [date]: hasContent } })),
  setNoteDates: (entries) =>
    set(state => ({ noteDates: { ...state.noteDates, ...entries } })),
}))

/**
 * content에 미완료 태스크가 있는지 확인.
 * 에디터 체크박스와 같은 규칙(classifyTaskLine)을 쓴다 — 예전엔 줄 맨 앞의 '- [ ]' 만 봐서
 * 들여쓴 하위 할 일, NotePlan 식 '* 할 일', 타임블록이 붙은 할 일이 있는 날에 점이 안 찍혔다.
 */
export function hasOpenTask(content: string): boolean {
  if (!content.includes('[ ]') && !content.includes('* ')) return false   // 대부분의 날을 빨리 거른다
  return content.split('\n').some(line => classifyTaskLine(line)?.type === 'open')
}

/**
 * 직접 쓴 내용이 있는지 확인.
 * 데일리 노트는 날짜를 열기만 해도 템플릿('# 날짜 / ## Tasks / ## Notes')으로 만들어지므로
 * 노트가 있다는 것만으로는 점을 찍을 수 없다. 머리말·빈 줄·내용 없는 목록 마커만
 * 있으면 '안 쓴 날'로 본다.
 */
export function hasNoteContent(content: string): boolean {
  return content.split('\n').some(line => {
    const t = line.trim()
    if (!t) return false
    if (/^#{1,6}(\s|$)/.test(t)) return false
    if (/^([-*+]|\d+[.)])(\s+\[.?\])?$/.test(t)) return false
    return true
  })
}
