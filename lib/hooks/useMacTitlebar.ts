'use client'
import { useEffect, useState } from 'react'

/**
 * 맥 데스크톱 앱(Tauri)인지 — 신호등 버튼이 창 안 왼쪽 위(약 76px)에 그려지는 환경.
 *
 * 그 자리를 비워야 하는 곳이 둘이다: 왼쪽 사이드바 머리줄, 그리고 사이드바를 닫았을 때
 * 맨 왼쪽이 되는 가운데 머리줄. 예전엔 사이드바에만 이 검사가 있어서, 사이드바를 닫으면
 * 머리줄의 버튼들이 신호등 밑으로 들어가 겹쳤다.
 * 서버 렌더와 첫 렌더를 맞추려고 마운트 뒤에 판단한다.
 */
export function useMacTitlebar(): boolean {
  const [mac, setMac] = useState(false)
  useEffect(() => {
    const tauri = '__TAURI_INTERNALS__' in window
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 브라우저에서만 알 수 있는 값
    setMac(tauri && /Mac/i.test(navigator.platform || navigator.userAgent))
  }, [])
  return mac
}

/** 신호등 버튼 세 개 + 여백. 사이드바 머리줄과 가운데 머리줄이 같은 값을 써야 줄이 맞는다. */
export const MAC_TRAFFIC_LIGHT_INSET = 80
