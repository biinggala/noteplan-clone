// node --test 로 앱 코드를 바로 돌리기 위한 해석 훅.
// 앱은 Next(번들러) 규칙으로 '@/lib/...' 별칭과 확장자 없는 import 를 쓰는데,
// Node 는 둘 다 모른다. 테스트 도구를 새로 들이지 않으려고(lock 파일 변경 최소화)
// Node 내장 타입 제거 + 이 훅 하나로 해결한다.
import { registerHooks } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const EXTS = ['.ts', '.tsx', '/index.ts']

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) specifier = pathToFileURL(path.join(root, specifier.slice(2))).href
    const local = specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('file:')
    if (!local || path.extname(specifier)) return next(specifier, context)
    try {
      return next(specifier, context)
    } catch (err) {
      for (const ext of EXTS) {
        try { return next(specifier + ext, context) } catch { /* 다음 확장자 */ }
      }
      throw err
    }
  },
})
