'use client'
/**
 * E2E(WebKit) 테스트 전용 에디터 페이지 — 개발 서버에서만 존재한다.
 *
 * 왜: 실제 화면은 Google 로그인과 Supabase 데이터가 있어야 열리므로 자동 테스트가
 * 들어갈 수 없다. 에디터(NoteEditor)만 가짜 후보 데이터로 띄워 입력·자동완성·
 * 들여쓰기·드래그를 WebKit 에서 검사한다.
 *
 * 파일 이름이 page.dev.tsx 라서 next.config 가 개발 서버일 때만 페이지로 인식한다.
 * 운영 빌드(Vercel·Tauri 정적 export)에는 이 경로가 없다.
 *
 * ?doc=<내용> 으로 처음 내용을 바꿀 수 있고, 현재 내용은 #e2e-content 에 그대로 비친다.
 */
import dynamic from 'next/dynamic'
import { useState } from 'react'
import type { FacetItem, LinkTarget } from '@/lib/db/noteRepository'

const NoteEditor = dynamic(() => import('@/components/editor/NoteEditor'), { ssr: false })

const facets: { tags: FacetItem[]; mentions: FacetItem[] } = {
  tags: [
    { value: '일기', uses: 40 },
    { value: 'journal/travel', uses: 47 },
    { value: 'journal', uses: 0, isPrefix: true, children: 1 },
  ],
  mentions: [
    { value: 'crng', uses: 0, isPrefix: true, children: 2 },
    { value: 'crng/이연주', uses: 12 },
    { value: 'crng/정세운', uses: 3 },
    { value: '이연주', uses: 5 },
  ],
}

const linkTargets: LinkTarget[] = [
  { id: 'n1', title: '방향성', type: 'project', updatedAt: 0, inbound: 3 },
  { id: 'n2', title: '제텔카스텐', type: 'project', updatedAt: 0, inbound: 1 },
]

function initialDoc(): string {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.search).get('doc') ?? ''
}

export default function E2EEditorPage() {
  const [content, setContent] = useState(initialDoc)
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)' }}>
      <pre id="e2e-content" style={{ display: 'none' }}>{content}</pre>
      <div style={{ flex: 1, minHeight: 0, maxWidth: 560, padding: '24px 32px' }}>
        <NoteEditor content={content} onChange={setContent} facets={facets} linkTargets={linkTargets} />
      </div>
    </div>
  )
}
