// Fails if a colour value appears anywhere outside theme.css.
import { readdirSync, readFileSync } from 'node:fs'
import { basename, extname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))

const SKIP_DIRS = new Set([
  '.git', '.venv', '.wrangler', '.temp', '.branches', '.pytest_cache', '__pycache__',
  'node_modules', 'dist', 'coverage', 'samples', 'backups', 'exports', 'docs',
])
const SKIP_FILES = new Set(['theme.css', 'package-lock.json', 'openapi.json', 'api-schema.d.ts'])
const EXTENSIONS = new Set([
  '.css', '.html', '.js', '.jsx', '.json', '.jsonc', '.mjs', '.py', '.sql', '.svg', '.ts', '.tsx',
  '.toml', '.yml', '.yaml', '.webmanifest',
])

const NAMES =
  'aqua|beige|black|blue|brown|coral|crimson|cyan|fuchsia|gold|gr[ae]y|green|indigo|ivory|khaki|' +
  'lime|magenta|maroon|navy|olive|orange|pink|purple|red|salmon|silver|teal|tomato|violet|white|yellow'
const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|' +
  'indigo|violet|purple|fuchsia|pink|rose'
const UTILITY =
  'bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|shadow|accent|caret|divide|placeholder'
const PROPERTY =
  'color|background(?:-color|Color)?|border(?:-[a-z-]+|[A-Z][A-Za-z]*)?|fill|stroke|outline(?:-color|Color)?|' +
  'stop-color|stopColor|caret-color|accent-color|theme_color|background_color|box-shadow|text-shadow'

const RULES = [
  ['hex colour', /(?<![\w&/])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/i],
  ['colour function', /\b(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch)\(/i],
  ['Tailwind palette class', new RegExp(`\\b(?:${UTILITY})-(?:(?:${PALETTE})-\\d{2,3}|white|black)\\b`)],
  ['arbitrary colour class', new RegExp(`\\b(?:${UTILITY})-\\[(?:${NAMES})\\]`, 'i')],
  ['named colour', new RegExp(`(?<![\\w-])(?:${PROPERTY})["']?\\s*[:=]\\s*[^;{}\\n]*?(?<![\\w-])(?:${NAMES})(?![\\w-])`, 'i')],
]

/** Returns the colour values found in a piece of text. */
export function findColors(text) {
  return text.split('\n').flatMap((line, index) =>
    RULES.flatMap(([rule, pattern]) => {
      const match = line.match(pattern)
      return match ? [{ line: index + 1, rule, match: match[0] }] : []
    }),
  )
}

function* files(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* files(path)
    } else if (EXTENSIONS.has(extname(entry.name)) && !SKIP_FILES.has(basename(entry.name))) {
      yield path
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let count = 0
  let scanned = 0
  for (const path of files(root)) {
    scanned += 1
    for (const found of findColors(readFileSync(path, 'utf8'))) {
      count += 1
      console.error(`${relative(root, path)}:${found.line}  ${found.rule}: ${found.match}`)
    }
  }
  if (count) {
    console.error(`\n${count} colour value(s) outside web/src/styles/theme.css. Use its variables.`)
    process.exit(1)
  }
  console.log(`No colour values outside theme.css (${scanned} files checked).`)
}
