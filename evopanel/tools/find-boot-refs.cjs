const fs = require('fs')
const path = require('path')
const ROOT = 'D:\\aigant\\evopanel\\src'
const patterns = [
  'waitForFirstSurfaceReady',
  'first-surface-ready',
  'publishStartupProgress',
  'oneagnt:startup-progress',
  'evo-home-dashboard',
  'chat-persistent-host',
  'evo-home-banner',
]
const results = {}
for (const p of patterns) results[p] = []
function walk(dir) {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (['node_modules', 'dist', '.git'].includes(e.name)) continue
      walk(full)
    } else if (/\.(js|ts|tsx|jsx|css|html)$/.test(e.name)) {
      let text
      try { text = fs.readFileSync(full, 'utf8') } catch { continue }
      for (const p of patterns) {
        if (text.includes(p)) results[p].push(full.replace('D:\\aigant\\evopanel\\', ''))
      }
    }
  }
}
walk(ROOT)
for (const p of patterns) {
  console.log(`\n=== ${p} ===`)
  for (const f of results[p]) console.log('  ' + f)
}
