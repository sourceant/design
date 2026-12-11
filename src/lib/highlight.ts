import type { HighlighterCore, ThemedToken } from 'shiki/core'

export type CodeToken = Pick<ThemedToken, 'content' | 'htmlStyle'>

const LANGS: Record<string, () => Promise<unknown>> = {
  py: () => import('shiki/langs/python.mjs'),
  ts: () => import('shiki/langs/typescript.mjs'),
  mts: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  js: () => import('shiki/langs/javascript.mjs'),
  mjs: () => import('shiki/langs/javascript.mjs'),
  cjs: () => import('shiki/langs/javascript.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  vue: () => import('shiki/langs/vue.mjs'),
  php: () => import('shiki/langs/php.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  rs: () => import('shiki/langs/rust.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  yml: () => import('shiki/langs/yaml.mjs'),
  md: () => import('shiki/langs/markdown.mjs'),
  sh: () => import('shiki/langs/shellscript.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  scss: () => import('shiki/langs/scss.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  kt: () => import('shiki/langs/kotlin.mjs'),
  rb: () => import('shiki/langs/ruby.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  h: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  cs: () => import('shiki/langs/csharp.mjs'),
  swift: () => import('shiki/langs/swift.mjs'),
  flow: () => import('./flowspec.tmLanguage.json').then(mod => ({ default: [{ ...mod.default, name: 'flowspec' }] })),
}

const NAMES: Record<string, string> = { mts: 'typescript', mjs: 'javascript', cjs: 'javascript', yml: 'yaml', sh: 'shellscript', kt: 'kotlin', rb: 'ruby', h: 'c', cs: 'csharp', md: 'markdown', py: 'python', ts: 'typescript', js: 'javascript', rs: 'rust', flow: 'flowspec' }

let highlighter: Promise<HighlighterCore> | null = null

function core() {
  highlighter ??= Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
    import('shiki/themes/github-light.mjs'),
    import('shiki/themes/github-dark.mjs'),
  ]).then(([{ createHighlighterCore }, { createJavaScriptRegexEngine }, light, dark]) =>
    createHighlighterCore({ themes: [light.default, dark.default], langs: [], engine: createJavaScriptRegexEngine() }),
  )
  return highlighter
}

function extensionOf(path: string): string {
  const name = path.split('/').pop() ?? path
  return name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
}

export function languageOf(path: string): string | null {
  const ext = extensionOf(path)
  return LANGS[ext] ? (NAMES[ext] ?? ext) : null
}

/**
 * Colour code as the file at `path` would be coloured, one token list per
 * line. Both themes are kept as CSS variables on each token, so the page's own
 * theme picks between them. Null where the language is unknown or there is no
 * browser to do it in.
 */
export async function highlight(path: string, code: string): Promise<CodeToken[][] | null> {
  const load = LANGS[extensionOf(path)]
  if (!load || typeof window === 'undefined') return null
  const shiki = await core()
  const lang = languageOf(path)!
  if (!shiki.getLoadedLanguages().includes(lang)) {
    await shiki.loadLanguage(((await load()) as { default: Parameters<HighlighterCore['loadLanguage']>[0] }).default)
  }
  const { tokens } = shiki.codeToTokens(code, { lang, themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false })
  return tokens.map(line => line.map(token => ({ content: token.content, htmlStyle: token.htmlStyle })))
}
