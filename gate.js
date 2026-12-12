/* DEEPDELL free-tools gate. Asks once per browser for an email and a Cloudflare Turnstile human check,
   then keeps a signed 30-day pass in localStorage. If the gate is not configured or the API cannot be
   reached, the tools stay open. Server-side tools send the pass in the X-Tool-Pass header. */
(function () {
  const gate = document.querySelector('[data-gate]');
  if (!gate) return;
  const API = 'https://deepdell-contact.deepdell-api.workers.dev';
  const KEY = 'dd-tool-pass';
  const lang = document.documentElement.lang || 'en';
  const form = gate.querySelector('form');
  const box = gate.querySelector('[data-captcha]');
  const btn = gate.querySelector('.gt-submit');
  const main = document.querySelector('main');
  let pass = null, token = '', widget = null, siteKey = '', loading = null;
  try { pass = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
  const valid = () => !!(pass && pass.token && pass.exp * 1000 > Date.now() + 60000);
  window.deepdellToolPass = () => (valid() ? pass.token : '');
  const msg = k => gate.querySelectorAll('[data-gmsg]').forEach(m => { m.hidden = m.getAttribute('data-gmsg') !== k; });

  function loadTurnstile() {
    if (loading) return loading;
    loading = new Promise((ok, no) => {
      if (window.turnstile) return ok();
      window.ddTurnstileReady = () => ok();
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=ddTurnstileReady';
      s.async = true; s.defer = true; s.onerror = no;
      document.head.appendChild(s);
    });
    return loading;
  }
  function render() {
    if (!window.turnstile || widget !== null) return;
    widget = window.turnstile.render(box, {
      sitekey: siteKey, theme: 'dark', language: lang === 'ms' ? 'ms' : lang, action: 'tool_access',
      callback: t => { token = t; msg(null); }, 'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; }
    });
  }
  function open() {
    gate.hidden = false;
    document.documentElement.classList.add('gt-lock');
    if (main) main.setAttribute('inert', '');
    loadTurnstile().then(render).catch(() => msg('error'));
    setTimeout(() => { const i = form.elements.email; if (i) i.focus(); }, 50);
  }
  function close() {
    gate.hidden = true;
    document.documentElement.classList.remove('gt-lock');
    if (main) main.removeAttribute('inert');
    document.dispatchEvent(new CustomEvent('deepdell:tools-unlocked'));
  }
  function boot() {
    return fetch(API + '/api/config', { headers: { Accept: 'application/json' } })
      .then(r => r.json())
      .then(c => { if (c && c.gateAvailable && c.turnstileSiteKey) { siteKey = c.turnstileSiteKey; open(); } })
      .catch(() => { });
  }
  window.deepdellOpenGate = () => { pass = null; try { localStorage.removeItem(KEY); } catch (e) { } if (siteKey) open(); else boot(); };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = String(form.elements.email.value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { msg('invalid'); form.elements.email.focus(); return; }
    if (!token) { msg('captcha'); return; }
    msg(null); btn.disabled = true; btn.querySelector('.b1').hidden = true; btn.querySelector('.b2').hidden = false;
    try {
      const r = await fetch(API + '/api/tool-access', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ email, news: form.elements.news.checked, token, tool: location.pathname, botcheck: form.elements.botcheck.value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) {
        msg(['invalid', 'captcha', 'rate'].includes(j.code) ? j.code : 'error');
        token = ''; try { window.turnstile.reset(widget); } catch (x) { }
        return;
      }
      pass = { token: j.pass, exp: j.exp };
      try { localStorage.setItem(KEY, JSON.stringify(pass)); } catch (x) { }
      if (typeof window.deepdellEvent === 'function') window.deepdellEvent('tools_unlocked', { news_opt_in: form.elements.news.checked });
      close();
    } catch (err) { msg('error'); }
    finally { btn.disabled = false; btn.querySelector('.b1').hidden = false; btn.querySelector('.b2').hidden = true; }
  });

  if (!valid()) boot();
})();
