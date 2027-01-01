#!/usr/bin/env node
'use strict';
// يبني صفحة اللعبة من src/ ويضعها في مجلدات النشر الثلاثة.
// الاستخدام (من جذر المشروع):  node tools/build.js
// يتطلب Node 18+ واتصال إنترنت أول مرة (لتحميل Tailwind CLI عبر npx).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const template = fs.readFileSync(path.join(src, 'template.html'), 'utf8');
const appJs = fs.readFileSync(path.join(src, 'app.js'), 'utf8');

if (appJs.includes('</script')) throw new Error('app.js must not contain "</script"');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tafshan-'));
const inCss = path.join(tmp, 'in.css');
const outCss = path.join(tmp, 'out.css');
fs.writeFileSync(inCss, '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n');

const content = [path.join(src, 'template.html'), path.join(src, 'app.js')].map(p => '"' + p + '"').join(',');
execSync(`npx --yes tailwindcss@3.4.17 -i "${inCss}" -o "${outCss}" --content ${content} --minify`, {
  stdio: 'inherit',
  cwd: root
});
const css = fs.readFileSync(outCss, 'utf8').trim();

const html = template
  .replace('/*__TAILWIND_CSS__*/', () => css)
  .replace('/*__APP_JS__*/', () => '\n' + appJs + '\n  ');

const targets = [
  'index.html', // used by the Render Static Site (P2P mode) — keep it at the repo root
  '1-instant-drag-and-drop/index.html',
  '2-cloudflare-worker/index.html',
  '3-node-server/public/index.html'
];
for (const t of targets) {
  fs.writeFileSync(path.join(root, t), html);
  console.log('wrote', t, (Buffer.byteLength(html) / 1024).toFixed(1) + ' KB');
}
fs.rmSync(tmp, { recursive: true, force: true });
