// Builds assets/legal/Cowcos-Code-and-Software-Licence.pdf from the licence text shown on the site.
// Usage: node scripts/build-licence-pdf.mjs <licence.json>   (JSON extracted from the rendered #jlegal-license section)
// Needs Playwright with Chromium; fonts come from assets/fonts (Inter, SIL OFL).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = process.cwd();
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const out = join(root, 'assets/legal/Cowcos-Code-and-Software-Licence.pdf');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const mail = (s) => esc(s).replace(/([\w.+-]+@[\w-]+\.[\w.-]+)/g, '<a href="mailto:$1">$1</a>');
const font = (w) => pathToFileURL(join(root, `assets/fonts/inter-${w}.woff`)).href;
const version = (data.blocks.find((b) => b.t === 'dl').rows.find((r) => r[0] === 'Version') || [, ''])[1];

const body = data.blocks.map((b) => {
  if (b.t === 'p') return `<p class="${b.lead ? 'lead' : ''}">${b.lead ? esc(b.text).replace(/^(.*?\.\s.*?\.)/, '<strong>$1</strong>') : mail(b.text)}</p>`;
  if (b.t === 'dl') return `<dl>${b.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${mail(v)}</dd></div>`).join('')}</dl>`;
  if (b.t === 'h3') return `<h2>${esc(b.text)}</h2>`;
  if (b.t === 'ul') return `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  throw new Error('Unhandled block ' + b.t);
}).join('\n');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Cowcos - ${esc(data.title)}</title>
<style>
@font-face{font-family:Inter;font-weight:400;src:url(${font(400)})}
@font-face{font-family:Inter;font-weight:600;src:url(${font(600)})}
@font-face{font-family:Inter;font-weight:700;src:url(${font(700)})}
@page{size:A4;margin:24mm 22mm 24mm}
*{box-sizing:border-box}
body{margin:0;color:#1a1c21;font:400 9.7pt/1.58 Inter,Arial,sans-serif;-webkit-print-color-adjust:exact}
.mark{margin:0 0 17mm;font-weight:700;font-size:11pt;letter-spacing:-.01em}
h1{margin:0 0 7mm;font-weight:700;font-size:26pt;line-height:1.1;letter-spacing:-.02em}
p{margin:0 0 3mm;max-width:150mm;orphans:3;widows:3}
p.lead{font-size:11pt;line-height:1.58;color:#2a2d34;margin-bottom:7mm}
dl{margin:0 0 7mm;border-top:1.6pt solid #1a1c21}
dl div{display:grid;grid-template-columns:44mm 1fr;gap:6mm;padding:2.2mm 0;border-bottom:.5pt solid #c9ccd2;break-inside:avoid}
dt{margin:0;font-size:7.6pt;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#6d717a;padding-top:1.1mm}
dd{margin:0;font-size:9.6pt}
h2{margin:6.5mm 0 2.2mm;font-size:11pt;font-weight:700;letter-spacing:-.005em;break-after:avoid}
ul{margin:0 0 3.4mm;padding-left:5.5mm;max-width:150mm}
li{margin:0 0 1.4mm}
a{color:#1a1c21;text-decoration:underline;text-decoration-color:#b0b3ba}
</style></head><body>
<div class="mark">Cowcos</div>
<h1>${esc(data.title)}</h1>
${body}
</body></html>`;

mkdirSync(join(root, 'assets/legal'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
const footer = `<div style="width:100%;padding:0 22mm;font:7.5pt Arial,sans-serif;color:#6d717a;display:flex;justify-content:space-between"><span>Cowcos &middot; ${esc(data.title)} &middot; ${esc(version.replace(/\. Last reviewed.*$/, ''))}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;
await page.pdf({ path: out, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: footer, margin: { top: '24mm', bottom: '24mm', left: '22mm', right: '22mm' } });
await browser.close();
console.log('wrote', out);
