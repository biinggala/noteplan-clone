import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  // '*.dev.tsx' 페이지(E2E 테스트용 화면 등)는 개발 서버에서만 라우트가 된다.
  // 운영 빌드에서는 기본 확장자만 보므로 page.dev.tsx 는 페이지가 아니다.
  ...(process.env.NODE_ENV === 'development' && {
    pageExtensions: ['tsx', 'ts', 'jsx', 'js', 'dev.tsx'],
  }),
  // STATIC_EXPORT=true → 정적 SPA export (Tauri 용)
  ...(process.env.STATIC_EXPORT === 'true' && {
    output: 'export',
    images: { unoptimized: true },
  }),
};

export default nextConfig;
