import { defineConfig, devices } from '@playwright/test'

/**
 * WebKit E2E — 맥 앱(Tauri)은 WKWebView 로 그리므로 크롬에서만 보고 '고쳤다'고 하면
 * 한글 입력·드래그·레이아웃이 맥 앱에서 다르게 깨지는 일이 있었다. 같은 엔진(WebKit)으로 돈다.
 *
 * 처음 한 번: npx playwright install webkit
 * 실행:      npm run test:e2e
 *
 * 3000 포트는 다른 도구가 쓰는 경우가 있어 3123 을 쓴다. 이미 떠 있는 개발 서버가
 * 있으면 그대로 쓴다.
 */
const PORT = Number(process.env.E2E_PORT ?? 3123)

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/e2e/editor`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
