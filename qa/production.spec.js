import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';

// While the free-tools gate is on, server tools need a signed pass. Sign one like the Worker does.
function toolPass() {
  const secret = process.env.TURNSTILE_SECRET_KEY || '';
  if (!secret) return '';
  const exp = Math.floor(Date.now() / 1000) + 600;
  const key = crypto.createHash('sha256').update(secret + ':tool-pass').digest();
  return exp + '.' + crypto.createHmac('sha256', key).update('tool-pass:' + exp).digest('base64url');
}

const BASE = 'https://deepdell.com';

// Tests that use the tools start already unlocked (as after the one-time email + human check).
// The audit test is the exception: it checks that the gate appears and blocks visitors without a pass.
test.beforeEach(async ({ page }, info) => {
  if (info.title.includes('production audit Worker')) return;
  await page.addInitScript(pass => {
    try { localStorage.setItem('dd-tool-pass', JSON.stringify({ token: pass || 'qa', exp: Math.floor(Date.now() / 1000) + 3600 })); } catch (e) { }
  }, toolPass());
});
const PAGES = [
  '/',
  '/services.html',
  '/shopify-plus.html',
  '/virtual-stores.html',
  '/magento-to-shopify-migration.html',
  '/shopify-b2b-wholesale.html',
  '/payment-gateway-integration.html',
  '/erp-integration.html',
  '/blog/',
  '/ai.html',
  '/data.html',
  '/automation.html',
  '/support.html',
  '/pricing.html',
  '/tools.html',
  '/utm-builder.html',
  '/ad-calculator.html',
  '/profit-calculator.html',
  '/seo-preview.html',
  '/discount-calculator.html',
  '/qr-generator.html',
  '/html-publisher.html',
  '/schema-generator.html',
  '/ai-files-generator.html',
  '/industries.html',
  '/contact.html',
  '/agentic-check.html',
  '/contact-card.html',
  '/game.html',
  '/arcade.html',
  '/commerce-calculator.html',
  '/privacy.html'
];

test('unknown URLs return the branded 404 page', async ({ page }) => {
  const response = await page.goto(BASE + '/this-page-does-not-exist', { waitUntil: 'domcontentloaded', timeout: 30000 });
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
});

test.describe.configure({ mode: 'serial' });

test('production pages load without browser errors', async ({ page }) => {
  const failures = [];
  page.on('pageerror', err => failures.push(err.message));
  for (const path of PAGES) {
    const response = await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 30000 });
    expect(response?.status(), path).toBe(200);
    expect(await page.title(), path).toMatch(/.+/);
  }
  expect(failures, 'browser page errors').toEqual([]);
});

test('GA4 loads only after consent on the production homepage', async ({ page }) => {
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 30000 });
  await expect(page.locator('#deepdell-consent')).toBeVisible();

  const before = await page.evaluate(() => ({
    tag: document.querySelector('script[src*="googletagmanager.com/gtag/js?id=G-K592HB9G99"]') !== null,
    gtag: typeof window.gtag === 'function',
    defaultDenied: Array.isArray(window.dataLayer) && window.dataLayer.some(
      item => item && item[0] === 'consent' && item[1] === 'default' &&
        item[2]?.analytics_storage === 'denied'
    )
  }));
  expect(before.tag, 'gtag.js must not load before consent').toBe(false);
  expect(before.gtag).toBe(true);
  expect(before.defaultDenied).toBe(true);

  await page.getByRole('button', { name: 'Allow analytics' }).click();
  await expect(page.locator('#deepdell-consent')).toHaveCount(0);

  const accepted = await page.evaluate(() => ({
    tag: document.querySelector('script[src*="googletagmanager.com/gtag/js?id=G-K592HB9G99"]') !== null,
    granted: Array.isArray(window.dataLayer) && window.dataLayer.some(
      item => item && item[0] === 'consent' && item[1] === 'update' &&
        item[2]?.analytics_storage === 'granted'
    )
  }));
  expect(accepted.tag).toBe(true);
  expect(accepted.granted).toBe(true);
});

test('consent rejection keeps analytics storage denied', async ({ page }) => {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.getByRole('button', { name: 'Reject' }).click();
  const denied = await page.evaluate(() => Array.isArray(window.dataLayer) && window.dataLayer.some(
    item => item && item[0] === 'consent' && item[1] === 'update' &&
      item[2]?.analytics_storage === 'denied'
  ));
  expect(denied).toBe(true);
  const tag = await page.evaluate(() => document.querySelector('script[src*="googletagmanager.com/gtag/js"]') !== null);
  expect(tag, 'gtag.js must not load after rejection').toBe(false);
});

test('mobile navigation opens and closes', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await context.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  const menu = page.locator('.menu');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await context.close();
});

test('Agentic Check reaches and executes the production audit Worker', async ({ page }) => {
  await page.goto(BASE + '/agentic-check.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  const result = await page.evaluate(async pass => {
    const api = 'https://deepdell-contact.deepdell-api.workers.dev';
    const config = await fetch(api + '/api/config').then(r => r.json());
    const post = h => fetch(api + '/api/audit', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'Accept': 'application/json', ...h},
      body: JSON.stringify({url: 'https://deepdell.com'})
    }).then(async r => ({status: r.status, body: await r.json()}));
    const blocked = config.gateAvailable ? await post({}) : null;
    const audit = (await post(pass ? {'X-Tool-Pass': pass} : {})).body;
    return {config, audit, blocked};
  }, toolPass());
  if (result.config.gateAvailable) {
    // The gate must refuse visitors without a pass, and the page must show the unlock box.
    expect(result.blocked.status).toBe(401);
    expect(result.blocked.body.code).toBe('gate');
    await expect(page.locator('[data-gate]')).toBeVisible({ timeout: 15000 });
    expect(process.env.TURNSTILE_SECRET_KEY, 'TURNSTILE_SECRET_KEY is needed to test the audit behind the gate').toBeTruthy();
  }
  expect(result.config.ok).toBe(true);
  expect(result.config.auditAvailable).toBe(true);
  expect(result.config.formProvider).toBe('web3forms');
  expect(result.config.contactAvailable).toBe(true);
  expect(typeof result.config.web3formsAccessKey).toBe('string');
  expect(result.config.web3formsAccessKey.length).toBeGreaterThan(10);
  expect(result.audit.ok).toBe(true);
  expect(result.audit.mode).toBe('server');
  expect(result.audit.results).toHaveLength(25);
});

test('Agentic audit returns discovery results when a public homepage blocks server-side fetching', async ({ page }) => {
  await page.goto(BASE + '/agentic-check.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  const audit = await page.evaluate(async pass => {
    const response = await fetch('https://deepdell-contact.deepdell-api.workers.dev/api/audit', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'Accept': 'application/json', ...(pass ? {'X-Tool-Pass': pass} : {})},
      body: JSON.stringify({url: 'https://www.daraz.pk/'})
    });
    return response.json();
  }, toolPass());
  expect(audit.ok).toBe(true);
  expect(audit.results).toHaveLength(25);
  expect(audit.homepage).toBeTruthy();
});

test('lead forms are wired to the Web3Forms helper', async ({ page }) => {
  for (const path of ['/contact.html', '/game.html', '/commerce-calculator.html', '/agentic-check.html']) {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await expect.poll(() => page.evaluate(() => typeof window.submitDeepdellForm === 'function')).toBe(true);
  }
});

test('translated pages are published with correct language metadata', async ({ page }) => {
  const LANGS = { fr: 'ltr', de: 'ltr', es: 'ltr', it: 'ltr', ar: 'rtl', ms: 'ltr', id: 'ltr' };
  for (const [lang, dir] of Object.entries(LANGS)) {
    for (const path of ['/', '/services.html', '/contact.html']) {
      const response = await page.goto(`${BASE}/${lang}${path}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      expect(response?.status(), `${lang}${path}`).toBe(200);
      const meta = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        alternates: document.querySelectorAll('link[rel="alternate"][hreflang]').length,
        switcher: document.querySelectorAll('.lang-menu a').length
      }));
      expect(meta.lang).toBe(lang);
      expect(meta.dir).toBe(dir);
      expect(meta.alternates).toBe(9);
      expect(meta.switcher).toBe(8);
    }
  }
});

test('pricing shows local currency defaults and the currency picker works', async ({ page }) => {
  const defaults = { ms: 'MYR', id: 'IDR', ar: 'AED', fr: 'EUR' };
  for (const [lang, cur] of Object.entries(defaults)) {
    await page.goto(`${BASE}/${lang}/pricing.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await expect(page.locator('#dd-cur')).toHaveValue(cur);
  }
  await page.goto(BASE + '/pricing.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.selectOption('#dd-cur', 'MYR');
  await expect(page.locator('.plan .amt').first()).toContainText('RM');
});

test('early sign-up popup opens from the footer, asks for consent and closes with Escape', async ({ page }) => {
  await page.goto(BASE + '/services.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await expect(page.locator('#dd-signup')).toBeHidden();
  await page.locator('footer [data-su-open]').click();
  await expect(page.locator('#dd-signup')).toBeVisible();
  await expect(page.locator('#dd-signup input[name="email"]')).toBeVisible();
  await expect(page.locator('#dd-signup input[name="phone"]')).not.toHaveAttribute('required', '');
  await expect(page.locator('#dd-signup input[name="consent"]')).toHaveAttribute('required', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dd-signup')).toBeHidden();
});


test('free tools calculate correctly in the browser', async ({ page }) => {
  await page.goto(BASE + '/ad-calculator.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.selectOption('[name="cur"]', 'USD');
  for (const [name, value] of [['spend', '1000'], ['revenue', '4000'], ['orders', '80'], ['margin', '40']]) {
    await page.fill(`[name="${name}"]`, value);
  }
  await expect(page.locator('[data-out="roas"]').first()).toHaveText('4.00×');
  await expect(page.locator('[data-out="be"]').first()).toHaveText('2.50×');

  await page.goto(BASE + '/utm-builder.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.fill('[name="url"]', 'https://example.com');
  await page.fill('[name="source"]', 'google');
  await page.fill('[name="medium"]', 'cpc');
  await page.fill('[name="campaign"]', 'spring_sale');
  await expect(page.locator('[data-out="link"]').first()).toHaveText('https://example.com/?utm_source=google&utm_medium=cpc&utm_campaign=spring_sale');
});


test('discount calculator, QR generator and file generator work in the browser', async ({ page }) => {
  await page.goto(BASE + '/discount-calculator.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.fill('[name="margin"]', '40');
  await page.fill('[name="discount"]', '10');
  await expect(page.locator('[data-out="extra"]').first()).toHaveText('33.3%');

  await page.goto(BASE + '/qr-generator.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.fill('[name="text"]', 'https://deepdell.com');
  await expect(page.locator('.qr-box svg path')).toHaveCount(1);

  await page.goto(BASE + '/ai-files-generator.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.fill('[name="name"]', 'Acme');
  await expect(page.locator('[data-out="llms"]').first()).toContainText('# Acme');
  await expect(page.locator('[data-out="robots"]').first()).toContainText('User-agent: GPTBot');
});

test('Cart Dash arcade game starts and scores', async ({ page }) => {
  await page.goto(BASE + '/arcade.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('[data-play="free"]').first().click();
  await expect(page.locator('[data-arcade]')).toHaveClass(/is-playing/);
  await page.locator('[data-arcade] canvas').click();
  await expect(page.locator('[data-o="lives"]')).toBeVisible();
});

test('blog index, posts, RSS and sitemap are published', async ({ page, request }) => {
  await page.goto(BASE + '/blog/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await expect(page.locator('h1')).toHaveCount(1);
  const href = await page.locator('.post-card h3 a').first().getAttribute('href');
  await page.goto(BASE + href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await expect(page.locator('h1')).toHaveCount(1);
  const ld = await page.$$eval('script[type="application/ld+json"]', n => n.map(x => x.textContent).join(' '));
  expect(ld).toContain('BlogPosting');
  expect((await request.get(BASE + '/blog/rss.xml')).status()).toBe(200);
  expect(await (await request.get(BASE + '/sitemap.xml')).text()).toContain('/blog/');
});

