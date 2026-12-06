'use client'
import {
  format, startOfMonth, endOfMonth, eachDayOfInterval,
  startOfWeek, endOfWeek, isSameMonth, isSameDay, isToday,
  addMonths, subMonths, parseISO,
  getWeek, getWeekYear,
} from 'date-fns'
import { useEffect, useRef, useState } from 'react'
import { useCalendarStore } from '@/lib/stores/calendarStore'
import { useCalendarEventStore } from '@/lib/stores/calendarEventStore'
import { useAuthStore } from '@/lib/stores/authStore'
import { refreshGoogleTokenNow } from '@/lib/google/withToken'
import { useTaskDotStore, hasOpenTask, hasNoteContent } from '@/lib/stores/taskDotStore'
import { fetchAllCalendarEventsForRange, CalendarFetchError, type GoogleCalendarEvent } from '@/lib/google/calendar'
import { getNoteSummariesByDateRange } from '@/lib/db/noteRepository'
import { useRouter, usePathname } from 'next/navigation'
import { startGoogleOAuth } from '@/lib/auth/googleOAuth'
import { createClient } from '@/lib/supabase/client'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
// 일요일 시작 주 + CW 번호가 그 행(일~토)과 일치하도록 하는 옵션
// (firstWeekContainsDate:4 = ISO식 규칙을 일요일 시작에 적용)
const WK = { weekStartsOn: 0 as const, firstWeekContainsDate: 4 as const }

export default function MiniCalendar() {
  const router = useRouter()
  const { selectedDate, selectedWeek, setSelectedDate, today, viewMonthDate: viewDate, setViewMonthDate: setViewDate } = useCalendarStore()

  const { googleAccessToken, googleAuthError } = useAuthStore()
  const {
    calendars, enabledCalendarIds,
    eventsByDate, mergeEvents, fetchGen,
    fetchingMonths, setFetchingMonth,
  } = useCalendarEventStore()
  const { taskDates, setTaskDates, noteDates, setNoteDates } = useTaskDotStore()

  // 토큰이 바뀌면(재연결/자동갱신) 캐시를 무시하고 강제 재fetch
  const fetchedTokenRef = useRef<string | null>(null)

  const monthStart = startOfMonth(viewDate)
  const monthEnd   = endOfMonth(viewDate)
  const calStart   = startOfWeek(monthStart, WK)
  const calEnd     = endOfWeek(monthEnd, WK)
  const allDays    = eachDayOfInterval({ start: calStart, end: calEnd })

  // Week rows
  const weeks: Date[][] = []
  for (let i = 0; i < allDays.length; i += 7) weeks.push(allDays.slice(i, i + 7))

  // ── 미니 캘린더 뷰 월 단위 이벤트 fetch ────────────────────────────────────
  useEffect(() => {
    if (!googleAccessToken || calendars.length === 0) return
    const monthKey = format(viewDate, 'yyyy-MM')

    // 토큰이 바뀌었으면 캐시 무시하고 재fetch (재연결/자동갱신 즉시 반영)
    const tokenChanged = fetchedTokenRef.current !== googleAccessToken
    // 토큰 변경 시 진행 중인 fetch가 있어도 무시 (race condition 방지)
    if (fetchingMonths.has(monthKey) && !tokenChanged) return
    const startStr = format(calStart, 'yyyy-MM-dd')
    const endStr   = format(calEnd,   'yyyy-MM-dd')
    const st = useCalendarEventStore.getState()
    const allFetched = !tokenChanged &&
      allDays.every(d => !st.needsFetch(format(d, 'yyyy-MM-dd')))
    if (allFetched) return
    fetchedTokenRef.current = googleAccessToken
    // 출발 시점의 세대 — 그 사이 캘린더를 켜고 끄면 결과를 버린다
    const gen = st.fetchGen

    const fill = (grouped: Record<string, GoogleCalendarEvent[]>) => {
      // 이벤트 없는 날도 빈 배열로 채워서 "이미 fetch됨" 표시
      const full: Record<string, GoogleCalendarEvent[]> = {}
      allDays.forEach(d => {
        const ds = format(d, 'yyyy-MM-dd')
        full[ds] = grouped[ds] ?? []
      })
      return full
    }
    setFetchingMonth(monthKey, true)
    fetchAllCalendarEventsForRange(googleAccessToken, calendars, st.enabledCalendarIds, startStr, endStr)
      .then(grouped => { mergeEvents(fill(grouped), { gen }) })
      .catch(err => {
        console.error('[MiniCalendar fetch]', err)
        // 일부 캘린더만 실패: 받은 만큼 보여주되 다음에 다시 불러오게 '불완전' 표시
        if (err instanceof CalendarFetchError) mergeEvents(fill(err.partial), { gen, incomplete: true })
        // 토큰 만료 → 바로 갱신 (새 토큰이 오면 이 effect 가 다시 돈다). 갱신도 실패하면 배너.
        else if (err instanceof Error && err.message === 'GOOGLE_TOKEN_EXPIRED') void refreshGoogleTokenNow()
      })
      .finally(() => {
        if (useCalendarEventStore.getState().fetchGen === gen) setFetchingMonth(monthKey, false)
      })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleAccessToken, calendars, enabledCalendarIds, viewDate, fetchGen])

  // ── 월 단위 노트 fetch → 태스크·내용 점 계산 ────────────────────────────
  useEffect(() => {
    const startStr = format(calStart, 'yyyy-MM-dd')
    const endStr   = format(calEnd,   'yyyy-MM-dd')

    getNoteSummariesByDateRange(startStr, endStr)
      .then(notes => {
        const entries: Record<string, boolean> = {}
        const written: Record<string, boolean> = {}
        // 기본값: false (태스크 없음 or 노트 없음)
        allDays.forEach(d => { const k = format(d, 'yyyy-MM-dd'); entries[k] = false; written[k] = false })
        notes.forEach(n => {
          if (!n.date) return
          entries[n.date] = hasOpenTask(n.content)
          written[n.date] = hasNoteContent(n.content)
        })
        setTaskDates(entries)
        setNoteDates(written)
      })
      .catch(console.error)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewDate])

  const handleDayClick = (day: Date) => {
    const dateStr = format(day, 'yyyy-MM-dd')
    setSelectedDate(dateStr)
    router.push(`/daily?date=${dateStr}`)
  }

  const cwKey = (weekStart: Date) => {
    const n = getWeek(weekStart, WK)
    const y = getWeekYear(weekStart, WK)
    return `${y}-W${n.toString().padStart(2, '0')}`
  }

  const todayDate       = parseISO(today)
  const selectedDateObj = parseISO(selectedDate)

  // 선택 표시는 그 노트를 실제로 보고 있을 때만 켠다.
  // selectedDate는 일반 노트로 이동해도 남아 있어서, 안 그러면 엉뚱한 날짜가
  // 계속 강조된 채로 보인다.
  // usePathname()은 서버에서 null이라 mounted 전에는 꺼둔다 (hydration 불일치 방지).
  const pathname = usePathname()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const showDaySelection  = mounted && pathname === '/daily'
  const showWeekSelection = mounted && pathname === '/weekly'

  return (
    // 상단 영역을 창 드래그 영역으로 (별도 빈 spacer 제거) — 날짜/월 버튼은 TauriTitlebarDrag가 드래그에서 제외
    <div data-tauri-drag-region className="electron-drag px-3 pb-3 pt-4">
      {/* 토큰 갱신 실패 배너 — 재연결 유도 */}
      {googleAuthError && (
        <div className="mb-2 rounded-md bg-red-500/15 border border-red-500/30 px-2.5 py-2 text-[11px] text-red-300">
          <div className="font-semibold mb-1">캘린더 연결 만료</div>
          <div className="text-red-300/70 mb-1.5 break-words leading-snug">{googleAuthError}</div>
          <button
            onClick={() => startGoogleOAuth(createClient(), { withCalendar: true })}
            className="px-2 py-0.5 rounded bg-red-500/30 hover:bg-red-500/50 text-red-100 transition-colors"
          >
            재연결
          </button>
        </div>
      )}

      {/* Month navigation */}
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => setViewDate(subMonths(viewDate, 1))}
          className="p-1 rounded hover:bg-[var(--hover-bg)] text-[var(--text-muted)] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex items-center gap-1">
          {/* 월 클릭 → 해당 월 Monthly Note */}
          <button
            onClick={() => router.push(`/monthly?month=${format(viewDate, 'yyyy-MM')}`)}
            className="text-sm font-medium text-[var(--text-primary)] hover:text-emerald-400 transition-colors"
            title="Open monthly note"
          >
            {format(viewDate, 'MMMM yyyy')}
          </button>
          {/* 오늘로 복귀 (현재 월이 아닐 때만 표시) */}
          {format(viewDate, 'yyyy-MM') !== format(new Date(), 'yyyy-MM') && (
            <button
              onClick={() => setViewDate(new Date())}
              className="text-[10px] px-1 py-0.5 rounded text-[var(--text-muted)]
                hover:text-[var(--text-primary)] transition-colors"
              style={{ backgroundColor: 'var(--hover-bg)' }}
              title="Go to today"
            >
              today
            </button>
          )}
        </div>
        <button
          onClick={() => setViewDate(addMonths(viewDate, 1))}
          className="p-1 rounded hover:bg-[var(--hover-bg)] text-[var(--text-muted)] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Column headers: CW + weekdays */}
      <div className="grid grid-cols-8 mb-1">
        <div className="text-center text-[10px] font-semibold text-amber-500/70 py-1 tracking-wide">
          CW
        </div>
        {WEEKDAYS.map(d => (
          <div key={d} className="text-center text-xs text-[var(--text-muted)] py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Week rows */}
      <div className="flex flex-col gap-0.5">
        {weeks.map(week => {
          const weekStart = week[0]   // 일요일
          const wk        = cwKey(weekStart)
          const cwNum     = getWeek(weekStart, WK).toString().padStart(2, '0')
          // 주간 노트를 보는 중이면 그 주 행 전체를 강조 (하루만 찍히던 문제)
          const isWeekSelected = showWeekSelection && selectedWeek === wk

          return (
            <div
              key={wk}
              className="grid grid-cols-8 rounded-md transition-colors"
              style={isWeekSelected
                ? { backgroundColor: 'color-mix(in srgb, var(--accent) 16%, transparent)' }
                : undefined}
            >
              {/* CW week number */}
              <button
                onClick={() => router.push(`/weekly?week=${wk}`)}
                className={`flex items-center justify-center text-[10px] font-semibold rounded transition-colors
                  ${isWeekSelected
                    ? ''
                    : 'text-amber-500/60 hover:text-amber-400 hover:bg-amber-500/10'}`}
                style={isWeekSelected ? { color: 'var(--accent)' } : undefined}
                title={`Open weekly note ${wk}`}
              >
                {cwNum}
              </button>

              {/* 7 day cells */}
              {week.map(day => {
                const dateStr        = format(day, 'yyyy-MM-dd')
                const isCurrentMonth = isSameMonth(day, viewDate)
                // 주 전체가 강조된 상태에선 개별 날짜 원형 강조를 끈다 (이중 강조 방지)
                const isSelected     = showDaySelection && !isWeekSelected && isSameDay(day, selectedDateObj)
                const isTodayDay     = isToday(day)
                const dayEvents = eventsByDate[dateStr] ?? []
                const hasEvents = dayEvents.length > 0
                const hasTasks  = taskDates[dateStr] === true
                // 할 일 점이 있으면 이미 '쓴 날'이라는 게 보이므로 내용 점은 그때만 뺀다
                const hasNote   = !hasTasks && noteDates[dateStr] === true

                // 이벤트 점 색상: 첫 번째 이벤트의 캘린더 색상
                const dotColor = dayEvents[0]?.calendarColor ?? '#f472b6'

                return (
                  <div key={dateStr} className="flex flex-col items-center">
                    <button
                      onClick={() => handleDayClick(day)}
                      className={`
                        w-full aspect-square flex items-center justify-center rounded-full text-xs
                        transition-colors font-medium
                        ${!isSelected ? 'hover:bg-[var(--bg-tertiary)]' : ''}
                        ${isSelected
                          ? ''
                          : isTodayDay
                            ? 'text-blue-400 font-bold'
                            : !isCurrentMonth
                              ? 'text-[var(--text-muted)] opacity-30'
                              : 'text-[var(--text-primary)]'}
                      `}
                      style={isSelected ? {
                        backgroundColor: 'var(--accent)',
                        color: '#ffffff',
                      } : undefined}
                    >
                      {format(day, 'd')}
                    </button>

                    {/* 내용·태스크·이벤트 점 */}
                    <div className="h-1.5 flex items-center justify-center gap-[3px] -mt-[1px]">
                      {/* 회색 채워진 작은 원 = 직접 쓴 내용 (할 일·일정이 없어도) */}
                      {hasNote && isCurrentMonth && (
                        <div
                          className="w-[5px] h-[5px] rounded-full"
                          style={{ backgroundColor: 'var(--text-secondary)', opacity: 0.6 }}
                        />
                      )}
                      {/* 주황 빈 원 = 미완료 태스크 */}
                      {hasTasks && isCurrentMonth && (
                        <div
                          className="w-[5px] h-[5px] rounded-full"
                          style={{
                            border: '1.5px solid rgb(251 146 60 / 0.85)',
                            backgroundColor: 'transparent',
                          }}
                        />
                      )}
                      {/* 컬러 채워진 원 = 캘린더 이벤트 */}
                      {hasEvents && isCurrentMonth && (
                        <div
                          className="w-[5px] h-[5px] rounded-full"
                          style={{ backgroundColor: dotColor, opacity: 0.85 }}
                        />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
