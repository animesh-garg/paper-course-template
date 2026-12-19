#!/usr/bin/env node
// Optional Slidev build/dev/export runner for courses that pair paper-course-template
// with slidev-theme-paper decks (L01.md, L02.md, ...).
// Standalone courses that link PDFs or external slides can call `node scripts/build-site.mjs` directly.

import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeSite } from './build-site.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const ENTRY_RE = /^(L\d{2}|P\d+)\.md$/
const BASE = (process.env.SLIDES_BASE ?? '/').replace(/\/?$/, '/')

function cleanEnv() {
  const env = { ...process.env }
  delete env.VSCODE_CWD
  return env
}

function discoverEntries() {
  return readdirSync(ROOT)
    .filter((f) => ENTRY_RE.test(f))
    .map((f) => basename(f, '.md'))
    .sort()
}

function run(args) {
  const r = spawnSync('npx', args, { cwd: ROOT, stdio: 'inherit', env: cleanEnv() })
  return r.status === 0
}

function pruneUnusedPublicDirs(id) {
  const publicDir = join(ROOT, 'public')
  const outDir = join(ROOT, 'dist', id)
  if (!existsSync(publicDir)) return
  const assetsDir = join(outDir, 'assets')
  const code = [join(outDir, 'index.html'),
    ...readdirSync(assetsDir).filter((f) => /\.(js|css|html)$/.test(f)).map((f) => join(assetsDir, f))]
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n')
  for (const dir of readdirSync(publicDir, { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name === id || code.includes(`/${dir.name}/`)) continue
    rmSync(join(outDir, dir.name), { recursive: true, force: true })
  }
}

function main() {
  const [command, idArg = 'all', ...rest] = process.argv.slice(2)
  const entries = discoverEntries()

  if (command === 'build') {
    if (!entries.length) {
      console.log(`No Slidev decks found. Wrote ${writeSite({ built: [] })}`)
      return
    }
    const ids = idArg === 'all' ? entries : [idArg]
    const results = ids.map((id) => {
      const ok = run(['slidev', 'build', `${id}.md`, '--base', `${BASE}${id}/`, '--out', `dist/${id}`])
      if (ok) pruneUnusedPublicDirs(id)
      return { id, ok }
    })
    if (idArg === 'all') writeSite({ built: results.filter((r) => r.ok).map((r) => r.id) })
    process.exit(results.every((r) => r.ok) ? 0 : 1)
  }

  if (command === 'dev') {
    if (!idArg || idArg === 'all') {
      console.error('Usage: node scripts/generate.mjs dev L01')
      process.exit(1)
    }
    process.exit(run(['slidev', `${idArg}.md`]) ? 0 : 1)
  }

  if (command === 'export') {
    const ids = idArg === 'all' ? entries : [idArg]
    const idx = rest.indexOf('--format')
    const format = idx !== -1 ? rest[idx + 1] : 'pdf'
    mkdirSync(join(ROOT, 'dist', 'pdf'), { recursive: true })
    const results = ids.map((id) => run([
      'slidev', 'export', `${id}.md`, '--with-clicks', '--wait', '3000',
      '--format', format, '--output', `dist/pdf/${id}.${format}`,
    ]))
    process.exit(results.every(Boolean) ? 0 : 1)
  }

  console.error('Usage: node scripts/generate.mjs <dev|build|export> <ID|all>')
  process.exit(1)
}

main()
