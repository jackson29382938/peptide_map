// Only the browser assets are public. Vercel builds api/ separately.
const { cpSync, mkdirSync } = require('node:fs')
mkdirSync('public', { recursive: true })
for (const path of [
  'index.html',
  'BPC-157_interactive_dashboard.html',
  'google9e5a33f1c42669c8.html',
  'robots.txt',
  'sitemap.xml',
  'css',
  'js',
  'assets',
  'pages',
]) {
  cpSync(path, 'public/' + path, { recursive: true, filter: (src) => !src.endsWith('package.json') })
}
