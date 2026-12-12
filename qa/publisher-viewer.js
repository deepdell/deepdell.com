// Responsive check for pages the Worker serves (not part of the static site, so qa/responsive.js never sees them):
// a shared HTML Publisher page, the password screen, the "not available" page, and the free-tools gate modal.
// Runs the real Worker code locally with in-memory storage. Fails on horizontal scroll, a hidden or oversized
// notice bar, clipped content, or a gate modal that does not fit the screen.
//   node qa/publisher-viewer.js [--quick]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'out', 'publisher');
const quick = process.argv.includes('--quick');
fs.mkdirSync(OUT, { recursive: true });
const D = n => ({ name: n, ...devices[n] });
const custom = (name, w, h, touch = false) => ({ name, viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
const ALL = [custom('Galaxy Z Fold folded 280', 280, 653, true), custom('Small phone 320', 320, 568, true), D('iPhone SE'), D('iPhone 13'), D('iPhone 14 Pro Max'), D('Pixel 7'),
  D('iPhone 13 landscape'), D('iPad Mini'), D('iPad Pro 11 landscape'), custom('Laptop 1280x720', 1280, 720), custom('Full HD 1920x1080', 1920, 1080), custom('TV 4K 3840x2160', 3840, 2160)];
const MATRIX = quick ? ALL.filter(d => ['Small phone 320', 'iPhone 13', 'iPad Mini', 'Laptop 1280x720'].includes(d.name)) : ALL;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const API = 'https://deepdell-contact.deepdell-api.workers.dev';

(async () => {
  const W = (await import(path.join(ROOT, 'worker', 'contact.js'))).default;
  const store = new Map();
  const env = { TURNSTILE_SITE_KEY: 'qa-site-key', TURNSTILE_SECRET_KEY: 'qa-secret',
    PAGES: { async put(k, v, o) { store.set(k, { v, m: o.metadata }); }, async getWithMetadata(k, o) { const x = store.get(k); if (!x) return { value: null, metadata: null }; return { value: o && o.type === 'stream' ? new Response(x.v).body : x.v, metadata: x.m }; }, async delete(k) { store.delete(k); } } };
  const call = (u, init = {}) => W.fetch(new Request(API + u, init), env);
  const pass = (await (async () => { const real = globalThis.fetch; globalThis.fetch = async u => new Response(JSON.stringify({ success: true, hostname: 'deepdell.com' })); const r = await call('/api/tool-access', { method: 'POST', headers: { Origin: 'https://deepdell.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'qa@deepdell.com', token: 't' }) }); globalThis.fetch = real; return (await r.json()).pass; })());
  const publish = async (file, pw) => (await (await call('/api/publish', { method: 'POST', headers: { Origin: 'https://deepdell.com', 'Content-Type': 'text/html', 'X-Tool-Pass': pass, ...(pw ? { 'X-Page-Password': pw } : {}) }, body: fs.readFileSync(file) })).json()).id;
  const open = await publish(path.join(__dirname, 'fixtures', 'publisher-sample.html'));
  const locked = await publish(path.join(__dirname, 'fixtures', 'publisher-sample.html'), 'qa-password-1');
  const PAGES = [['shared page', API + '/p/' + open, 'page'], ['password screen', API + '/p/' + locked, 'form'], ['not available', API + '/p/' + 'Q'.repeat(22), 'form'], ['tools gate (EN)', 'http://localhost:8768/qr-generator.html', 'gate'], ['tools gate (AR)', 'http://localhost:8768/ar/agentic-check.html', 'gate']];
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8768);
  const browser = await chromium.launch();
  const fails = [];
  for (const dev of MATRIX) {
    const { name, defaultBrowserType, ...opts } = dev;
    const ctx = await browser.newContext(opts);
    await ctx.route(/^https?:\/\/(?!localhost|deepdell-contact|challenges\.cloudflare)/, r => r.abort());
    await ctx.route('https://challenges.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: "window.turnstile={render(el){el.innerHTML='<div style=\"height:65px;max-width:300px;border:1px solid #345\"></div>';return 1},reset(){}};setTimeout(()=>window.ddTurnstileReady&&window.ddTurnstileReady(),5);" }));
    await ctx.route(API + '/**', async route => {
      const q = route.request(); const headers = { ...q.headers() }; if (!headers.origin || headers.origin.startsWith('http://localhost')) headers.origin = 'https://deepdell.com';
      const res = await W.fetch(new Request(q.url(), { method: q.method(), headers, body: ['GET', 'HEAD'].includes(q.method()) ? undefined : q.postDataBuffer() }), env);
      const h = Object.fromEntries(res.headers); if (h['access-control-allow-origin']) h['access-control-allow-origin'] = 'http://localhost:8768';
      await route.fulfill({ status: res.status, headers: h, body: Buffer.from(await res.arrayBuffer()) });
    });
    for (const [label, url, kind] of PAGES) {
      const page = await ctx.newPage();
      await page.goto(url, { waitUntil: 'load' });
      if (kind === 'gate') await page.waitForSelector('[data-gate]:not([hidden])', { timeout: 5000 }).catch(() => fails.push(`${label} @ ${name}: gate did not open`));
      await page.waitForTimeout(250);
      const res = await page.evaluate(kind => {
        const vw = document.documentElement.clientWidth, vh = window.innerHeight, out = [];
        if (document.documentElement.scrollWidth > vw + 1) out.push(`horizontal scroll (${document.documentElement.scrollWidth}px > ${vw}px)`);
        if (kind === 'page') {
          const bar = document.querySelector('dd-publisher-notice'); const r = bar && bar.getBoundingClientRect();
          if (!r || r.height < 18) out.push('notice bar missing'); else if (r.height > (vw < 600 ? 56 : 44)) out.push(`notice bar too tall (${Math.round(r.height)}px)`);
          if (r && (r.left < -1 || r.right > vw + 1)) out.push('notice bar wider than the screen');
          const h1 = document.getElementById('title').getBoundingClientRect(); if (h1.left < -1 || h1.right > vw + 1) out.push('page heading clipped');
          if (document.getElementById('title').dataset.js !== 'ran') out.push('page script did not run');
        }
        if (kind === 'gate') { const c = document.querySelector('.gt-card').getBoundingClientRect(); if (c.left < 0 || c.right > vw + 1 || c.height > vh) out.push('gate card does not fit'); }
        if (kind === 'form') { const f = document.querySelector('.box,div'); const r = f.getBoundingClientRect(); if (r.left < 0 || r.right > vw + 1) out.push('form clipped'); }
        return out;
      }, kind);
      res.forEach(m => fails.push(`${label} @ ${name}: ${m}`));
      await page.screenshot({ path: path.join(OUT, `${label.replace(/\W+/g, '_')}__${name.replace(/\W+/g, '_')}.jpg`), type: 'jpeg', quality: 55 });
      await page.close();
    }
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(`\nPUBLISHER / GATE RESPONSIVE CHECK: ${PAGES.length * MATRIX.length} page-device combinations across ${MATRIX.length} devices`);
  if (fails.length) { fails.forEach(f => console.log('  FAIL  ' + f)); process.exit(1); }
  console.log(`all clear. Screenshots: qa/out/publisher/`);
})().catch(e => { console.error(e); process.exit(1); });
