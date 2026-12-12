/* DEEPDELL HTML Publisher. Sends one HTML file to the DEEPDELL Worker, which stores it for 1, 7 or 30 days
   and returns a random, unlisted link. Delete links are kept only in this browser (localStorage). */
(function () {
  const box = document.querySelector('[data-publisher]');
  if (!box) return;
  const API = 'https://deepdell-contact.deepdell-api.workers.dev';
  const MAX = 2 * 1024 * 1024;
  const KEY = 'dd-published';
  const lang = document.documentElement.lang || 'en';
  const LOC = lang === 'ar' ? 'ar-u-nu-latn' : lang;
  const $ = s => box.querySelector(s);
  const $$ = s => [...box.querySelectorAll(s)];
  const form = $('form');
  const input = form.elements.file;
  const drop = $('[data-drop]');
  const btn = $('[data-publish]');
  let file = null;

  const msg = k => { $$('[data-msg]').forEach(m => { m.hidden = m.getAttribute('data-msg') !== k; }); };
  const date = iso => { try { return new Date(iso).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return iso; } };
  const size = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(p => p && p.id && Date.parse(p.expires) > Date.now()) : []; } catch (e) { return []; } };
  const store = a => { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, 30))); } catch (e) { } };

  function pick(f) {
    file = null; msg(null);
    const out = $('[data-out="file"]');
    if (!f) { out.hidden = true; return; }
    if (!/\.html?$/i.test(f.name)) { out.hidden = true; msg('type'); return; }
    if (f.size > MAX) { out.hidden = true; msg('too_large'); return; }
    if (!f.size) { out.hidden = true; msg('empty'); return; }
    file = f; out.textContent = f.name + ' · ' + size(f.size); out.hidden = false;
  }
  input.addEventListener('change', () => pick(input.files && input.files[0]));
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; pick(f); });

  function busy(on) { btn.disabled = on; btn.querySelector('.b1').hidden = on; btn.querySelector('.b2').hidden = !on; }

  function showResult(p) {
    $('[data-state="empty"]').hidden = true;
    $('[data-state="ready"]').hidden = false;
    const a = $('[data-out="link"]'); a.href = p.url; a.textContent = p.url;
    $('[data-out="open"]').href = p.url;
    $('[data-out="expires"]').textContent = date(p.expires);
    $('[data-out="locked"]').hidden = !p.locked;
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!file) { msg('nofile'); return; }
    const pw = form.elements.pw.value;
    if (pw && ([...pw].length < 6 || [...pw].length > 64)) { msg('pw_length'); return; }
    if (!form.elements.agree.checked) { msg('agree'); return; }
    msg(null); busy(true);
    try {
      const body = await file.arrayBuffer();
      const r = await fetch(API + '/api/publish', { method: 'POST', headers: Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'X-Expiry-Days': form.elements.days.value, 'X-Tool-Pass': typeof window.deepdellToolPass === 'function' ? window.deepdellToolPass() : '' }, pw ? { 'X-Page-Password': encodeURIComponent(pw) } : {}), body });
      const j = await r.json().catch(() => ({}));
      if (j.code === 'gate' && typeof window.deepdellOpenGate === 'function') { msg(null); window.deepdellOpenGate(); return; }
      if (!r.ok || !j.ok) { const code = j.code === 'pw_invalid' ? 'pw_length' : j.code; msg(code && $('[data-msg="' + code + '"]') ? code : 'error'); return; }
      const rec = { id: j.id, url: j.url, expires: j.expires, token: j.deleteToken, name: file.name, locked: !!j.protected };
      store([rec].concat(load()));
      showResult(rec); render();
      if (typeof window.deepdellEvent === 'function') window.deepdellEvent('html_page_published', { expiry_days: Number(form.elements.days.value), password_protected: !!pw });
      form.reset(); pick(null);
    } catch (err) { msg('error'); }
    finally { busy(false); }
  });

  $('[data-copy]').addEventListener('click', async ev => {
    const b = ev.currentTarget, url = $('[data-out="link"]').href;
    try { await navigator.clipboard.writeText(url); } catch (e) { const t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (x) { } t.remove(); }
    b.querySelector('.b1').hidden = true; b.querySelector('.b2').hidden = false;
    setTimeout(() => { b.querySelector('.b1').hidden = false; b.querySelector('.b2').hidden = true; }, 1600);
  });

  const list = $('[data-list]'), tpl = $('template[data-row]');
  function render() {
    const items = load(); store(items);
    list.textContent = '';
    $('[data-state="none"]').hidden = items.length > 0;
    items.forEach(p => {
      const li = tpl.content.firstElementChild.cloneNode(true);
      li.querySelector('.pb-name').textContent = p.name || p.id;
      li.querySelector('.pb-exp').textContent = date(p.expires);
      li.querySelector('a').href = p.url;
      const del = li.querySelector('[data-del]');
      del.addEventListener('click', async () => {
        if (del.querySelector('.b2').hidden) { del.querySelector('.b1').hidden = true; del.querySelector('.b2').hidden = false; return; }
        del.disabled = true;
        try {
          const r = await fetch(API + '/api/publish/' + encodeURIComponent(p.id), { method: 'DELETE', headers: { 'X-Delete-Token': p.token || '' } });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || !j.deleted) throw new Error('delete');
          store(load().filter(x => x.id !== p.id));
          if ($('[data-out="link"]').href === p.url) { $('[data-state="ready"]').hidden = true; $('[data-state="empty"]').hidden = false; }
          msg(null); render();
        } catch (e) { del.disabled = false; msg('delete'); }
      });
      list.appendChild(li);
    });
  }
  render();
})();
