import fs from 'node:fs'
const html = 'dist/index.html'
const src = fs.readFileSync(html, 'utf8')
// Load one classic script from file:// without cross-origin module fetches.
if (!src.includes('type="module"') || fs.readdirSync('dist/assets').filter(x=>x.endsWith('.js')).length !== 1)
  throw new Error('Expected one script')
fs.writeFileSync(html, src.replace('type="module"', 'defer').replaceAll(' crossorigin',''))
