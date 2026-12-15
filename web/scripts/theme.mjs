// Reads theme.css for the places that cannot use CSS variables (manifest, meta tags).
import { readFileSync } from 'node:fs'

const themeFile = new URL('../src/styles/theme.css', import.meta.url)

function variables(block) {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]),
  )
}

/** Returns the light and dark values of every theme variable. */
export function readTheme(css = readFileSync(themeFile, 'utf8')) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const light = source.match(/:root\s*\{([^}]*)\}/)
  const dark = source.match(/prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/)
  if (!light || !dark) throw new Error('theme.css needs a light :root block and a dark one')
  const lightValues = variables(light[1])
  return { light: lightValues, dark: { ...lightValues, ...variables(dark[1]) } }
}
