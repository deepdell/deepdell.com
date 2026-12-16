// HTML Publisher + free-tools gate: Worker unit tests (no network). Run: node qa/publisher.test.mjs
const W = (await import(new URL('../worker/contact.js', import.meta.url))).default;
let failed = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) failed++; };
const kv = () => { const store = new Map(); return { store, async put(k, v, o) { store.set(k, { v, m: o.metadata, ttl: o.expirationTtl }); },
  async getWithMetadata(k, o) { const x = store.get(k); if (!x) return { value: null, metadata: null }; return { value: o && o.type === 'stream' ? new Response(x.v).body : x.v, metadata: x.m }; },
  async delete(k) { store.delete(k); } }; };
const allow = { limit: async () => ({ success: true }) };
const H = 'https://deepdell-contact.deepdell-api.workers.dev', O = { Origin: 'https://deepdell.com' };
console.log('\nHTML PUBLISHER WORKER TESTS');

// publishing
let PAGES = kv(); let env = { PAGES, PUBLISH_LIMITER: allow, UNLOCK_LIMITER: allow };
const post = (body, h = {}, e = env) => W.fetch(new Request(H + '/api/publish', { method: 'POST', headers: { ...O, 'Content-Type': 'text/html', ...h }, body }), e);
let r = await post('<!doctype html><html><head><title>t</title></head><body><p>Hello</p></body></html>', { 'X-Expiry-Days': '7' }); let j = await r.json();
ok(r.status === 200 && /^[A-Za-z0-9_-]{22}$/.test(j.id) && j.url === H + '/p/' + j.id, 'publish returns a random 22-character id');
ok(PAGES.store.get('p:' + j.id).ttl === 7 * 86400, 'page expires after the chosen days');
r = await W.fetch(new Request(H + '/p/' + j.id), env); let t = await r.text(); const csp = r.headers.get('content-security-policy');
ok(r.status === 200 && t.includes('<p>Hello</p>') && /<body><dd-publisher-notice/.test(t), 'page served top-level with the notice bar first in <body>');
ok(csp.startsWith('sandbox allow-scripts') && !csp.includes('allow-same-origin') && csp.includes("connect-src 'none'") && csp.includes("form-action 'none'") && csp.includes("frame-ancestors 'none'"), 'sandbox CSP: opaque origin, no network, no forms, no framing');
ok(r.headers.get('x-robots-tag').startsWith('noindex'), 'noindex header');
r = await W.fetch(new Request(H + '/p/' + j.id + '/raw'), env); ok(r.status === 301 && r.headers.get('location') === '/p/' + j.id, 'old /raw links redirect to the page');
for (const [label, html, re] of [['no <body> tag', '<!doctype html><html><head><title>x</title></head><p>x</p></html>', /<\/head><dd-publisher-notice/], ['fragment only', '<p>x</p>', /^<dd-publisher-notice/], ['doctype kept first', '<!DOCTYPE html><p>x</p>', /^<!DOCTYPE html><dd-publisher-notice/]]) {
  r = await post(html); const id = (await r.json()).id; t = await (await W.fetch(new Request(H + '/p/' + id), env)).text(); ok(re.test(t), 'notice placement: ' + label);
}
r = await post('<p>x</p>', { 'X-Expiry-Days': '90' }); ok(r.status === 400 && (await r.json()).code === 'expiry', 'only 1, 7 or 30 days');
r = await post('a'.repeat(2 * 1024 * 1024 + 1)); ok(r.status === 413, 'over 2 MB refused');
r = await post('<form><input type="password"></form>'); ok((await r.json()).code === 'password', 'uploaded password fields refused');
r = await post(new Uint8Array([0xff, 0xfe, 0, 0x41])); ok((await r.json()).code === 'not_text', 'binary refused');
r = await post('   '); ok((await r.json()).code === 'empty', 'empty refused');
r = await W.fetch(new Request(H + '/api/publish', { method: 'POST', headers: { 'Content-Type': 'text/html' }, body: '<p>x</p>' }), env); ok(r.status === 403, 'requests without the deepdell.com Origin refused');
r = await W.fetch(new Request(H + '/api/publish/' + j.id, { method: 'DELETE', headers: { ...O, 'X-Delete-Token': 'wrong' } }), env); ok(r.status === 403, 'wrong delete token refused');
r = await W.fetch(new Request(H + '/api/publish/' + j.id, { method: 'DELETE', headers: { ...O, 'X-Delete-Token': j.deleteToken } }), env); ok(r.status === 200 && !PAGES.store.has('p:' + j.id), 'delete with token');
r = await W.fetch(new Request(H + '/p/' + j.id), env); ok(r.status === 404, 'deleted page is gone');
r = await W.fetch(new Request(H + '/p/../../etc'), env); ok(r.status === 404, 'invalid id 404');

// passwords
r = await post('<p>secret stuff</p>', { 'X-Page-Password': encodeURIComponent('short') }); ok((await r.json()).code === 'pw_length', 'password under 6 characters refused');
r = await post('<p>secret stuff</p>', { 'X-Page-Password': encodeURIComponent('pässwört 123') }); j = await r.json(); ok(j.protected, 'password accepted');
ok(!JSON.stringify(PAGES.store.get('p:' + j.id).m).includes('pässwört'), 'password not stored in plain text');
r = await W.fetch(new Request(H + '/p/' + j.id), env); t = await r.text(); ok(t.includes('This page is protected') && !t.includes('secret stuff'), 'locked page shows the password form only');
const unlock = (pw) => W.fetch(new Request(H + '/p/' + j.id, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ password: pw }) }), env);
r = await unlock('nope-nope'); ok(r.status === 401, 'wrong password refused');
r = await unlock('pässwört 123'); const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
ok(r.status === 303 && /HttpOnly/.test(r.headers.get('set-cookie')) && /Secure/.test(r.headers.get('set-cookie')), 'right password sets a secure cookie');
r = await W.fetch(new Request(H + '/p/' + j.id, { headers: { Cookie: cookie } }), env); ok((await r.text()).includes('secret stuff') && r.headers.get('cache-control').includes('no-store'), 'unlocked page served, not cached');
r = await W.fetch(new Request(H + '/p/' + j.id, { headers: { Cookie: 'dd_' + j.id + '=guess' } }), env); ok((await r.text()).includes('This page is protected'), 'forged cookie refused');
let n = 0; const env2 = { ...env, UNLOCK_LIMITER: { limit: async () => ({ success: ++n <= 3 }) } };
for (let i = 0; i < 4; i++) r = await W.fetch(new Request(H + '/p/' + j.id, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=x' + i }), env2);
ok(r.status === 429, 'unlock attempts rate limited');

// free-tools gate
const real = globalThis.fetch; let verdict = { success: true, hostname: 'deepdell.com' }; const leads = [];
globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('siteverify')) return new Response(JSON.stringify(verdict)); if (u.includes('web3forms')) { leads.push(JSON.parse(o.body)); return new Response('{}'); } return real(u, o); };
const genv = { ...env, TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET_KEY: 'secret', WEB3FORMS_ACCESS_KEY: 'w3', TOOL_LIMITER: allow, AUDIT_LIMITER: allow };
const access = (b) => W.fetch(new Request(H + '/api/tool-access', { method: 'POST', headers: { ...O, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), genv);
r = await access({ email: 'bad', token: 't' }); ok((await r.json()).code === 'invalid', 'gate: invalid email refused');
r = await access({ email: 'a@b.co' }); ok((await r.json()).code === 'captcha', 'gate: missing human check refused');
verdict = { success: true, hostname: 'evil.example' }; r = await access({ email: 'a@b.co', token: 't' }); ok((await r.json()).code === 'captcha', 'gate: human check from another hostname refused');
verdict = { success: true, hostname: 'deepdell.com' }; r = await access({ email: 'a@b.co', token: 't', news: true, tool: '/qr-generator.html' }); j = await r.json();
ok(j.ok && /^\d{10}\.[A-Za-z0-9_-]{43}$/.test(j.pass) && leads.length === 1 && leads[0].news_and_offers.startsWith('Yes'), 'gate: pass issued and lead emailed');
r = await post('<p>x</p>', {}, genv); ok(r.status === 401, 'gate on: publish without a pass refused');
r = await post('<p>x</p>', { 'X-Tool-Pass': j.pass }, genv); ok(r.status === 200, 'gate on: publish with a pass works');
r = await post('<p>x</p>', { 'X-Tool-Pass': j.pass.replace(/.$/, c => c === 'A' ? 'B' : 'A') }, genv); ok(r.status === 401, 'gate on: tampered pass refused');
const cfg = await (await W.fetch(new Request(H + '/api/config', { headers: O }), genv)).json(); ok(cfg.gateAvailable === true, 'gate is reported as enabled when configured'); ok(cfg.contactAvailable === true && !Object.hasOwn(cfg, 'web3formsAccessKey'), 'public config exposes provider availability, never the Web3Forms access key');
globalThis.fetch = real;
console.log(failed ? `\n${failed} publisher test(s) FAILED` : '\nall publisher tests passed');
process.exit(failed ? 1 : 0);
