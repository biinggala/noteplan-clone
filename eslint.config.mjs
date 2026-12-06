import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // MCP 서버 테스트·스모크 스크립트는 모양이 정해지지 않은 JSON 응답을 그대로 들여다본다.
    // 여기에 타입을 다 붙이면 테스트가 검사하려는 '서버가 실제로 돌려준 것'을 가린다.
    files: ["mcp-server/test/**", "mcp-server/src/smoke.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    // 이 규칙이 잡는 곳은 전부 의도한 것이라 경고로만 둔다:
    //  - 마운트된 뒤에야 알 수 있는 값(Portal 의 document.body, Tauri 여부)을 정하는 곳
    //    → 서버 렌더와 첫 화면이 달라지지 않게(하이드레이션 불일치 방지) 일부러 효과에서 정한다.
    //  - 대상(title 등)이 바뀌면 이전 결과를 비우고 새로 불러오는 곳.
    // 고치려면 구조를 바꿔야 해 얻는 것보다 깨질 위험이 크다. 새로 생기는 건 경고로 보인다.
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // 빌드 산출물·작업 사본 — 앱 코드가 아니다 (Tauri 빌드가 만든 JS, 에이전트 작업 트리 사본 등)
    "src-tauri/target/**",
    "src-tauri/gen/**",
    ".claude/**",
    "dist/**",
    "mcp-server/dist/**",
    "supabase/.temp/**",
  ]),
]);

export default eslintConfig;
