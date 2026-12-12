const ALLOWED_ORIGINS = new Set(['https://deepdell.com', 'https://www.deepdell.com']);
const MAX_AUDIT_BODY = 12000;
const MAX_FETCH_BYTES = 300000;
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT = 5000;
const HOME_TIMEOUT = 10000;

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/\"/g, '&quot;').replace(/'/g, '&#039;');
const clean = (value, max = 3000) => String(value ?? '').trim().slice(0, max);

function requestOrigin(request) {
  const origin = request.headers.get('Origin');
  return ALLOWED_ORIGINS.has(origin) ? origin : 'https://deepdell.com';
}
// Browsers always send Origin on these cross-origin calls; requests without one
// (scripts, curl, other servers) are refused so the API is not an open fetch proxy.
function originAllowed(request) {
  return ALLOWED_ORIGINS.has(request.headers.get('Origin'));
}
function response(body, status = 200, request) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': requestOrigin(request || new Request('https://deepdell.com')),
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept, X-Expiry-Days, X-Delete-Token, X-Page-Password, X-Tool-Pass',
      'Vary': 'Origin',
      'Cache-Control': 'no-store'
    }
  });
}
function fail(message, status, request, code) { return response(code ? { error: message, code } : { error: message }, status, request); }

function isIPv4(host) { return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host); }
function isPrivateIPv4(host) {
  if (!isIPv4(host)) return false;
  const p = host.split('.').map(Number);
  if (p.some(n => n > 255)) return true;
  const [a,b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}
function isPrivateHostname(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return !h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || isPrivateIPv4(h) || h.includes(':');
}
function validPublicUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { throw new Error('Please enter a valid public website URL.'); }
  if (!['http:','https:'].includes(u.protocol)) throw new Error('Only HTTP and HTTPS websites can be audited.');
  if (u.username || u.password) throw new Error('Authenticated URLs cannot be audited.');
  if (u.port && !['80','443'].includes(u.port)) throw new Error('Only standard HTTP/HTTPS ports are supported.');
  if (isPrivateHostname(u.hostname)) throw new Error('Please enter a public website accessible from the Internet.');
  u.hash = '';
  u.pathname = u.pathname || '/';
  return u;
}

// Prefer Cloudflare's Rate Limiting binding (shared across isolates, see wrangler.toml).
// The in-memory map below is only a per-isolate fallback when no binding is configured.
async function limited(request, env, binding, keyPrefix, limit) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const limiter = env && env[binding];
  if (limiter && typeof limiter.limit === 'function') {
    try { const { success } = await limiter.limit({ key: `${keyPrefix}:${ip}` }); return !success; } catch {}
  }
  return rateLimited(request, keyPrefix, limit);
}
const rateMap = new Map();
function rateLimited(request, keyPrefix, limit) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();
  const old = rateMap.get(key);
  if (!old || now - old.start >= 60000) {
    rateMap.set(key, { start: now, count: 1 });
    if (rateMap.size > 500) rateMap.clear();
    return false;
  }
  old.count += 1;
  return old.count > limit;
}

const checks = [
  ['Core Discovery','robots.txt','/robots.txt',true],['Core Discovery','sitemap.xml','/sitemap.xml',true],['Core Discovery','sitemap index','/sitemap_index.xml',false],['Core Discovery','security.txt','/security.txt',false],
  ['AI Discovery','llms.txt','/llms.txt',true],['AI Discovery','llms-full.txt','/llms-full.txt',false],['AI Discovery','llms.md','/llms.md',false],['AI Discovery','llms-full.md','/llms-full.md',false],
  ['Agent Documents','agent.md','/agent.md',false],['Agent Documents','agents.md','/agents.md',false],['Agent Documents','agent.json','/agent.json',false],['Agent Documents','agents.json','/agents.json',false],['Agent Documents','ai.txt','/ai.txt',false],['Agent Documents','ai.md','/ai.md',false],['Agent Documents','ai.json','/ai.json',false],['Agent Documents','model-context.md','/model-context.md',false],
  ['Machine Context','machine-readable.md','/machine-readable.md',false],['Machine Context','machine-readable.txt','/machine-readable.txt',false],['Machine Context','ai-agent.md','/ai-agent.md',false],['Machine Context','agentic.md','/agentic.md',false],['Machine Context','agentic.json','/agentic.json',false],
  ['Additional Discovery','humans.txt','/humans.txt',false],['Additional Discovery','sitemap.txt','/sitemap.txt',false],['Additional Discovery','security.txt (well-known)','/.well-known/security.txt',false],['Additional Discovery','favicon.svg','/assets/favicon.svg',false]
];

async function fetchPublic(url, timeoutMs = FETCH_TIMEOUT) {
  let current;
  try { current = validPublicUrl(url); } catch { return { status:0, ok:false, text:'', finalUrl:url, error:'blocked' }; }
  for (let hop=0; hop<=MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(current.href, { method:'GET', redirect:'manual', cache:'no-store', headers:{'User-Agent':'DEEPDELL-Agentic-Audit/2.1','Accept':'text/html,text/plain,application/json,*/*;q=0.1'}, signal:controller.signal });
      if (r.status>=300 && r.status<400) {
        const location = r.headers.get('Location');
        if (!location || hop===MAX_REDIRECTS) return {status:r.status,ok:false,text:'',finalUrl:current.href,error:'redirect'};
        try { current=validPublicUrl(new URL(location,current.href).href); } catch { return {status:r.status,ok:false,text:'',finalUrl:current.href,error:'redirect-blocked'}; }
        continue;
      }
      if (r.status<200 || r.status>=400) return {status:r.status,ok:false,text:'',finalUrl:current.href};
      const len=Number(r.headers.get('Content-Length')||0);
      if (len>MAX_FETCH_BYTES) return {status:r.status,ok:false,text:'',finalUrl:current.href,error:'too-large'};
      const reader=r.body?.getReader();
      if (!reader) return {status:r.status,ok:true,text:'',finalUrl:current.href};
      const decoder=new TextDecoder(); let text='',bytes=0;
      while(bytes<MAX_FETCH_BYTES){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_FETCH_BYTES){try{await reader.cancel()}catch{}return {status:r.status,ok:false,text:'',finalUrl:current.href,error:'too-large'};}text+=decoder.decode(value,{stream:true});}
      text+=decoder.decode();
      return {status:r.status,ok:true,text,finalUrl:current.href};
    } catch { return {status:0,ok:false,text:'',finalUrl:current.href,error:'timeout'}; }
    finally { clearTimeout(timer); }
  }
  return {status:0,ok:false,text:'',finalUrl:current.href,error:'redirect'};
}
function stripHtml(html){return html.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim();}
function meta(html,name,attr='name'){const re=new RegExp(`<meta[^>]+${attr}=[\"']${name}[\"'][^>]+content=[\"']([^\"']*)[\"']|<meta[^>]+content=[\"']([^\"']*)[\"'][^>]+${attr}=[\"']${name}[\"']`,'i');const m=html.match(re);return m?(m[1]||m[2]||''):'';}
function linkHref(html,rel){const m=html.match(new RegExp(`<link[^>]+rel=[\"']${rel}[\"'][^>]+href=[\"']([^\"']+)[\"']|<link[^>]+href=[\"']([^\"']+)[\"'][^>]+rel=[\"']${rel}[\"']`,'i'));return m?(m[1]||m[2]||''):'';}
function title(html){const m=html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);return m?stripHtml(m[1]):'';}
function count(html,tag){return(html.match(new RegExp(`<${tag}(?:\s|>)`,'gi'))||[]).length;}
function hasLd(html){return/<script[^>]+type=[\"']application\/ld\+json[\"'][^>]*>/i.test(html);}
function validJson(text){try{JSON.parse(text);return true}catch{return false}}

async function audit(request,body,env){
  if(!originAllowed(request))return fail('Origin not allowed.',403,request);
  if(await limited(request,env,'AUDIT_LIMITER','audit',6))return fail('Too many audit requests. Please wait a minute and try again.',429,request);
  if(!(await passValid(request,env)))return gateFail(request);
  let u;try{u=validPublicUrl(body.url)}catch(e){return fail(e.message,400,request)}
  const base=`${u.protocol}//${u.host}`;
  const home=await fetchPublic(u.href,HOME_TIMEOUT);
  // Some public sites (marketplaces, WAF-protected stores, bot-managed
  // platforms) can block server-side homepage fetches while still
  // exposing public discovery files. Do not abort the discovery audit.
  const html=home.ok ? home.text : '';
  const canonicalRaw=linkHref(html,'canonical');
  let canonical=false;try{canonical=!!canonicalRaw&&new URL(canonicalRaw,u.href).href.replace(/\/$/,'')===u.href.replace(/\/$/,'')}catch{}
  const lang=(html.match(/<html[^>]+lang=[\"']([^\"']+)/i)||[])[1]||'';
  const titleText=title(html),desc=meta(html,'description'),og=!!meta(html,'og:title','property');
  const bodyText=stripHtml(html),h1=count(html,'h1')>0,headings=count(html,'h1')+count(html,'h2')+count(html,'h3'),links=count(html,'a'),schema=hasLd(html);
  const results=[];
  for(let i=0;i<checks.length;i+=8){const batch=checks.slice(i,i+8);const out=await Promise.all(batch.map(async([group,name,path,standard])=>{const r=await fetchPublic(base+path,FETCH_TIMEOUT);let found=r.ok&&r.status>=200&&r.status<300&&!!r.text.trim();return{group,name,path,standard,found,status:r.status}}));results.push(...out)}
  const found=n=>!!results.find(x=>x.name===n)?.found;
  const seoPoints=(u.protocol==='https:'?3:0)+(home.status>=200&&home.status<400?2:0)+(canonical?3:0)+(titleText.length>=20&&titleText.length<=65?2:0)+(desc.length>=70&&desc.length<=170?3:0)+(!!lang?1:0)+(og?1:0)+(schema?3:0)+(h1&&bodyText.length>=500&&headings>=3?2:0);
  const machinePoints=(found('robots.txt')?5:0)+(found('sitemap.xml')?5:0)+(found('sitemap index')?2:0)+(found('security.txt')?1:0)+(found('sitemap.txt')?1:0)+Math.min(6,results.filter(x=>x.group==='Additional'&&x.found&&!['security.txt','sitemap.txt'].includes(x.name)).length*2);
  const agentDocs=results.filter(x=>x.group==='Agent Documents'&&x.found).length;
  const llmPoints=(found('llms.txt')?8:0)+(found('llms-full.txt')?4:0)+(found('llms.md')?2:0)+(found('llms-full.md')?2:0)+(agentDocs>0?4:0);
  const identityPoints=(found('machine-readable.md')?5:0)+(found('machine-readable.txt')?4:0)+(found('ai-agent.md')?4:0)+(found('agentic.md')?4:0)+(found('agentic.json')?3:0);
  const protocolPoints=0;
  const clamp=n=>Math.max(0,Math.min(20,Math.round(n)));
  const categories={technicalSeo:clamp(seoPoints),machineDiscovery:clamp(machinePoints),llmReadability:clamp(llmPoints),agentIdentity:clamp(identityPoints),agentProtocols:clamp(protocolPoints)};
  return response({ok:true,base:u.href.replace(/\/$/,''),mode:'server',homepage:{available:home.ok&&!!home.text,status:home.status,finalUrl:home.finalUrl,title:titleText,description:desc,canonical:canonicalRaw,canonicalPass:canonical,lang,og,structuredData:schema,h1,headings,links,textLength:bodyText.length,error:home.error||''},results,categories},200,request);
}


/* ───────── HTML Publisher ─────────
   Anyone on deepdell.com can publish one self-contained HTML file (max 2 MB) for 1, 7 or 30 days.
   Pages live in Workers KV and expire automatically. Each page gets a random 128-bit address that is
   never listed or linked, and is served with noindex headers. The page itself runs in a CSP sandbox:
   an opaque origin with no cookies or storage, no form submission and no network requests (fetch,
   XHR, WebSocket, beacons). Password fields are refused at upload to discourage phishing. */
const PUBLISH_MAX_BYTES = 2 * 1024 * 1024;
const PUBLISH_DAYS = new Set([1, 7, 30]);
const PAGE_ID = /^[A-Za-z0-9_-]{22}$/;
const REPORT_EMAIL = 'bonjour.deepdell@gmail.com';

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
// Page passwords: PBKDF2-SHA256 with a random salt per page. The iteration count is kept modest so the
// check fits the Workers CPU budget; unlock attempts are rate limited per visitor (UNLOCK_LIMITER).
async function pwHash(pw, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 10000 }, key, 256);
  return b64url(new Uint8Array(bits));
}
function cookieValue(request, name) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? m[1] : '';
}
async function readCapped(request, max) {
  const reader = request.body && request.body.getReader();
  if (!reader) return new Uint8Array(0);
  const parts = []; let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch {} return null; }
    parts.push(value);
  }
  const out = new Uint8Array(size); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

async function publish(request, env) {
  if (!originAllowed(request)) return fail('Origin not allowed.', 403, request, 'origin');
  if (!env.PAGES) return fail('Publishing is not configured.', 503, request, 'unavailable');
  if (await limited(request, env, 'PUBLISH_LIMITER', 'publish', 5)) return fail('Too many uploads. Please wait a minute and try again.', 429, request, 'rate');
  if (!(await passValid(request, env))) return gateFail(request);
  const days = Number(request.headers.get('X-Expiry-Days') || 7);
  if (!PUBLISH_DAYS.has(days)) return fail('Choose 1, 7 or 30 days.', 400, request, 'expiry');
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > PUBLISH_MAX_BYTES) return fail('The file is larger than 2 MB.', 413, request, 'too_large');
  const bytes = await readCapped(request, PUBLISH_MAX_BYTES);
  if (bytes === null) return fail('The file is larger than 2 MB.', 413, request, 'too_large');
  let html;
  try { html = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return fail('The file must be a UTF-8 HTML text file.', 415, request, 'not_text'); }
  if (!html.trim()) return fail('The file is empty.', 400, request, 'empty');
  if (html.includes('\u0000') || !/<[a-z!][^>]*>/i.test(html)) return fail('The file must be an HTML page.', 415, request, 'not_text');
  if (/<input\b[^>]*\btype\s*=\s*["']?password/i.test(html)) return fail('Pages with password fields cannot be published.', 400, request, 'password');
  let lock = null;
  const rawPw = request.headers.get('X-Page-Password');
  if (rawPw) {
    let pw; try { pw = decodeURIComponent(rawPw); } catch { return fail('Invalid password.', 400, request, 'pw_invalid'); }
    if ([...pw].length < 6 || [...pw].length > 64) return fail('The password must be 6 to 64 characters.', 400, request, 'pw_length');
    const salt = randomToken(16);
    lock = { s: salt, d: await pwHash(pw, salt), k: randomToken(16) };
  }
  const id = randomToken(16);
  const deleteToken = randomToken(24);
  const expires = Date.now() + days * 86400000;
  const metadata = { e: expires, h: await sha256(deleteToken), s: bytes.byteLength };
  if (lock) metadata.p = lock;
  await env.PAGES.put('p:' + id, html, { expirationTtl: days * 86400, metadata });
  const base = new URL(request.url).origin;
  return response({ ok: true, id, url: `${base}/p/${id}`, expires: new Date(expires).toISOString(), deleteToken, bytes: bytes.byteLength, protected: !!lock }, 200, request);
}

async function unpublish(request, env, id) {
  if (!originAllowed(request)) return fail('Origin not allowed.', 403, request, 'origin');
  if (!env.PAGES) return fail('Publishing is not configured.', 503, request, 'unavailable');
  if (await limited(request, env, 'PUBLISH_LIMITER', 'publish', 5)) return fail('Too many requests. Please wait a minute and try again.', 429, request, 'rate');
  if (!PAGE_ID.test(id)) return fail('Page not found.', 404, request, 'not_found');
  const token = request.headers.get('X-Delete-Token') || '';
  const { metadata } = await env.PAGES.getWithMetadata('p:' + id, { type: 'stream' });
  if (!metadata) return response({ ok: true, deleted: true }, 200, request);
  if (!sameText(await sha256(token), metadata.h)) return fail('This delete link is not valid.', 403, request, 'token');
  await env.PAGES.delete('p:' + id);
  return response({ ok: true, deleted: true }, 200, request);
}

const PAGE_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet, noimageindex',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=()'
};
function notFoundPage() {
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="20"><title>Page not available</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#011434;color:#fff;font:16px/1.6 Manrope,system-ui,sans-serif;text-align:center;padding:24px}a{color:#24e4f2}</style></head><body><div><h1>This page is not available</h1><p>It may have expired or been deleted by the person who published it.</p><p>Just published it? New pages can take up to a minute to reach every location. This page checks again every 20 seconds.</p><p><a href="https://deepdell.com/html-publisher.html" target="_top" rel="noopener">Publish your own HTML page</a></p></div></body></html>',
    { status: 404, headers: { ...PAGE_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" } });
}
function unlockPage(id, wrong) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>Password required</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#011434;color:#fff;font:16px/1.6 Manrope,system-ui,-apple-system,"Segoe UI",sans-serif}
.box{width:100%;max-width:380px;padding:30px;border:1px solid rgba(137,249,253,.2);border-radius:10px;background:#062247}
h1{margin:0 0 6px;font-size:22px}p{margin:0 0 18px;color:#9db3ca;font-size:14px}label{display:block;margin-bottom:6px;font-size:13px;font-weight:600;color:#c7d6e4}
input{box-sizing:border-box;width:100%;min-height:46px;padding:10px 12px;border:1px solid rgba(137,249,253,.3);border-radius:6px;background:#041226;color:#fff;font:inherit}
input:focus{outline:2px solid #24e4f2;outline-offset:2px}button{margin-top:14px;width:100%;min-height:46px;border:0;border-radius:6px;background:#24e4f2;color:#011434;font:700 15px Manrope,system-ui,sans-serif;cursor:pointer}
.err{margin:12px 0 0;padding:9px 11px;border:1px solid rgba(255,120,120,.4);border-radius:6px;background:rgba(255,99,99,.1);color:#ffb4b4;font-size:13px}.fine{margin:16px 0 0;font-size:12px;color:#7189a4}
</style></head><body><form class="box" method="post" action="/p/${id}"><h1>This page is protected</h1><p>Enter the password you were given to open it.</p>
<label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="off" required maxlength="64" autofocus>
${wrong ? '<p class="err" role="alert">That password is not right. Please try again.</p>' : ''}<button type="submit">Open page</button>
<p class="fine">Shared with DEEPDELL HTML Publisher. User-uploaded content, not checked by DEEPDELL.</p></form></body></html>`;
  return new Response(html, { status: wrong ? 401 : 200, headers: { ...PAGE_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" } });
}
async function pageMeta(env, id) {
  if (!env.PAGES) return null;
  const { value, metadata } = await env.PAGES.getWithMetadata('p:' + id, { type: 'stream' });
  if (value && typeof value.cancel === 'function') { try { await value.cancel(); } catch {} }
  if (value === null || !metadata || (metadata.e && metadata.e < Date.now())) return null;
  return metadata;
}
const unlocked = (request, id, meta) => !meta.p || sameText(cookieValue(request, 'dd_' + id), meta.p.k);
async function viewer(request, env, id, origin) {
  const meta = await pageMeta(env, id);
  if (!meta) return notFoundPage();
  if (!unlocked(request, id, meta)) return unlockPage(id, false);
  return viewerPage(id, origin, !!meta.p);
}
async function unlock(request, env, id) {
  const meta = await pageMeta(env, id);
  if (!meta) return notFoundPage();
  if (!meta.p) return new Response(null, { status: 303, headers: { Location: `/p/${id}` } });
  if (await limited(request, env, 'UNLOCK_LIMITER', 'unlock:' + id, 10)) return new Response('Too many attempts. Please wait a minute and try again.', { status: 429, headers: { ...PAGE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' } });
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > 2000) return unlockPage(id, true);
  let pw = '';
  try { const form = await request.formData(); pw = String(form.get('password') || '').slice(0, 64); } catch {}
  if (!pw || !sameText(await pwHash(pw, meta.p.s), meta.p.d)) return unlockPage(id, true);
  const maxAge = Math.max(60, Math.min(43200, Math.floor((meta.e - Date.now()) / 1000)));
  return new Response(null, { status: 303, headers: { ...PAGE_HEADERS, Location: `/p/${id}`, 'Cache-Control': 'no-store',
    'Set-Cookie': `dd_${id}=${meta.p.k}; Path=/p/${id}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax` } });
}
function viewerPage(id, origin, locked) {
  const report = `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent('Report a published page: ' + id)}&body=${encodeURIComponent('Page: ' + origin + '/p/' + id + '\n\nWhat is wrong with this page?\n')}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>Shared page</title><style>
html,body{margin:0;height:100%;background:#fff}body{display:flex;flex-direction:column;font:12px/1.4 Manrope,system-ui,-apple-system,"Segoe UI",sans-serif}
.dd-bar{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;padding:7px 14px;background:#011434;color:#9db3ca;border-bottom:1px solid rgba(36,228,242,.35)}
.dd-bar b{color:#fff;font-weight:700;letter-spacing:.02em}.dd-bar a{color:#24e4f2;text-decoration:none;padding:4px 0}.dd-bar a:hover{text-decoration:underline}.dd-sp{flex:1 1 auto}
iframe{flex:1 1 auto;width:100%;border:0;display:block}</style></head><body>
<div class="dd-bar" role="banner"><b>DEEPDELL HTML Publisher</b><span>User-uploaded page. Not created or checked by DEEPDELL.</span><span class="dd-sp"></span><a href="${report}">Report this page</a><a href="https://deepdell.com/html-publisher.html" target="_blank" rel="noopener">Publish your own</a></div>
<iframe src="/p/${id}/raw" title="Shared page" sandbox="allow-scripts allow-popups allow-modals allow-downloads" referrerpolicy="no-referrer"></iframe>
</body></html>`;
  return new Response(html, { status: 200, headers: { ...PAGE_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': locked ? 'private, no-store' : 'public, max-age=300',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
}
async function rawPage(request, env, id) {
  if (!env.PAGES) return notFoundPage();
  const { value, metadata } = await env.PAGES.getWithMetadata('p:' + id, { type: 'text' });
  if (value === null || (metadata && metadata.e && metadata.e < Date.now())) return notFoundPage();
  if (metadata && metadata.p && !unlocked(request, id, metadata)) return new Response('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Locked</title><p style="font-family:system-ui,sans-serif;padding:20px">This page is password protected. <a href="/p/' + id + '" target="_top">Enter the password</a>.</p>',
    { status: 403, headers: { ...PAGE_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" } });
  return new Response(value, { status: 200, headers: { ...PAGE_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': metadata && metadata.p ? 'private, no-store' : 'private, max-age=60',
    // Sandbox without allow-same-origin gives the page an opaque origin. connect-src and form-action
    // stop it sending data anywhere; frame-ancestors keeps it inside the viewer on this host.
    'Content-Security-Policy': "sandbox allow-scripts allow-popups allow-modals allow-downloads; default-src * data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'self'" } });
}

/* ───────── Free-tools access gate ─────────
   Visitors confirm they are human (Cloudflare Turnstile) and leave an email once; the lead is emailed to
   DEEPDELL through Web3Forms and the browser gets a signed 30-day pass. The gate is only on when both
   TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are set, so the tools keep working until the keys exist.
   Server-side tools (audit, publish) require a valid pass while the gate is on. */
const PASS_DAYS = 30;
const gateOn = (env) => !!(env && env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY);
async function passKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.TURNSTILE_SECRET_KEY + ':tool-pass'));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
async function signPass(env, exp) {
  const sig = await crypto.subtle.sign('HMAC', await passKey(env), new TextEncoder().encode('tool-pass:' + exp));
  return `${exp}.${b64url(new Uint8Array(sig))}`;
}
async function passValid(request, env) {
  if (!gateOn(env)) return true;
  const token = request.headers.get('X-Tool-Pass') || '';
  const m = token.match(/^(\d{10})\.([A-Za-z0-9_-]{43})$/);
  if (!m || Number(m[1]) * 1000 < Date.now()) return false;
  return sameText(await signPass(env, m[1]), token);
}
const gateFail = (request) => fail('Please unlock the free tools first.', 401, request, 'gate');
async function toolAccess(request, env) {
  if (!originAllowed(request)) return fail('Origin not allowed.', 403, request, 'origin');
  if (!gateOn(env)) return fail('Access check is not configured.', 503, request, 'unavailable');
  if (await limited(request, env, 'TOOL_LIMITER', 'tool', 10)) return fail('Too many attempts. Please wait a minute and try again.', 429, request, 'rate');
  if (Number(request.headers.get('Content-Length') || 0) > 6000) return fail('Request is too large.', 413, request, 'error');
  let body; try { body = await request.json(); } catch { return fail('Invalid request.', 400, request, 'error'); }
  const email = clean(body.email, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('Please enter a valid email address.', 400, request, 'invalid');
  if (clean(body.botcheck, 200)) return fail('Submission rejected.', 400, request, 'error');
  const token = clean(body.token, 4000);
  if (!token) return fail('Please complete the human check.', 400, request, 'captcha');
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY); form.append('response', token);
  const ip = request.headers.get('CF-Connecting-IP'); if (ip) form.append('remoteip', ip);
  let verdict = {};
  try { verdict = await (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })).json(); } catch {}
  const host = String(verdict.hostname || '').toLowerCase();
  if (!verdict.success || !['deepdell.com', 'www.deepdell.com'].includes(host)) return fail('The human check failed. Please try again.', 400, request, 'captcha');
  const news = body.news === true;
  const tool = clean(body.tool, 120).replace(/[^\w./-]/g, '');
  if (env.WEB3FORMS_ACCESS_KEY) {
    try {
      await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ access_key: env.WEB3FORMS_ACCESS_KEY, subject: 'DEEPDELL Free Tools Lead', from_name: 'DEEPDELL Website', email,
          tool, news_and_offers: news ? 'Yes, opted in' : 'No', message: `Free tools unlocked from ${tool || 'a tool page'}. News and offers: ${news ? 'opted in' : 'not opted in'}.`, botcheck: '' }) });
    } catch {}
  }
  const exp = Math.floor(Date.now() / 1000) + PASS_DAYS * 86400;
  return response({ ok: true, pass: await signPass(env, exp), exp }, 200, request);
}

export default { async fetch(request,env){
  const url=new URL(request.url);
  if(request.method==='OPTIONS')return response({ok:true},200,request);
  const pageMatch=url.pathname.match(/^\/p\/([^/]+)(\/raw)?\/?$/);
  if(pageMatch){
    if(!PAGE_ID.test(pageMatch[1]))return notFoundPage();
    if(request.method==='POST'&&!pageMatch[2])return unlock(request,env,pageMatch[1]);
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed.',{status:405});
    return pageMatch[2]?rawPage(request,env,pageMatch[1]):viewer(request,env,pageMatch[1],url.origin);
  }
  if(url.pathname==='/api/tool-access'){
    if(request.method!=='POST')return fail('Method not allowed.',405,request);
    return toolAccess(request,env);
  }
  if(url.pathname==='/api/publish'){
    if(request.method!=='POST')return fail('Method not allowed.',405,request);
    return publish(request,env);
  }
  const delMatch=url.pathname.match(/^\/api\/publish\/([^/]+)$/);
  if(delMatch){
    if(request.method!=='DELETE')return fail('Method not allowed.',405,request);
    return unpublish(request,env,delMatch[1]);
  }
  if(url.pathname==='/api/config'){
    if(!originAllowed(request))return fail('Origin not allowed.',403,request);
    return response({ok:true,auditAvailable:true,publishAvailable:!!env.PAGES,gateAvailable:gateOn(env),turnstileSiteKey:gateOn(env)?env.TURNSTILE_SITE_KEY:'',formProvider:'web3forms',contactAvailable:!!env.WEB3FORMS_ACCESS_KEY,web3formsAccessKey:env.WEB3FORMS_ACCESS_KEY||''},200,request);
  }
  if(url.pathname==='/api/audit'){
    if(request.method==='POST'){
      const length=Number(request.headers.get('Content-Length')||0);if(length>MAX_AUDIT_BODY)return fail('Request is too large.',413,request);
      let body;try{body=await request.json()}catch{return fail('Invalid request.',400,request)}
      return audit(request,body,env);
    }
    if(request.method==='GET'){
      const raw=url.searchParams.get('url')||'';
      if(raw.length>4000)return fail('Audit URL is too long.',413,request);
      return audit(request,{url:raw},env);
    }
    return fail('Method not allowed.',405,request);
  }
  if(url.pathname==='/api/contact'){
    if(request.method!=='POST')return fail('Method not allowed.',405,request);
    if(!originAllowed(request))return fail('Origin not allowed.',403,request);
    if(await limited(request,env,'CONTACT_LIMITER','contact',10))return fail('Too many submissions. Please wait a minute and try again.',429,request);
    if(!env.WEB3FORMS_ACCESS_KEY)return fail('Contact delivery is not configured.',503,request);
    let body;try{body=await request.json()}catch{return fail('Invalid request.',400,request)}
    const email=clean(body.email,254);
    const name=clean(body.name,160);
    const message=clean(body.message,6000);
    const website=clean(body.website,500);
    const company=clean(body.company,200);
    const service=clean(body.service,200);
    if(!email||!email.includes('@'))return fail('A valid email address is required.',400,request);
    if(!name||!message)return fail('Name and message are required.',400,request);
    if(clean(body.website_field,200))return fail('Submission rejected.',400,request);
    const formData={access_key:env.WEB3FORMS_ACCESS_KEY,subject:'DEEPDELL Website Lead',from_name:'DEEPDELL Website',name,email,company,service,website,message,botcheck:''};
    const r=await fetch('https://api.web3forms.com/submit',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(formData)});
    const json=await r.json().catch(()=>({}));
    if(!r.ok||json.success===false)return fail(json.message||'Web3Forms submission failed.',502,request);
    return response({ok:true,provider:'web3forms'},200,request);
  }
  return fail('Not found.',404,request);
}};