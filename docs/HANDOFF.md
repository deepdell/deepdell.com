# DEEPDELL Website: Handoff for a New Tool or Session

Paste or attach this file at the start of a new session. Read it first, then read `CLAUDE.md`, `docs/project-documentation.md` and `docs/brand-guidelines.md`. Date: 2026-12-03.

## 1. The project in four lines

- **What:** deepdell.com, the website of DEEPDELL, a digital engineering agency (Shopify and Shopify Plus, AI agents, automation, data and BI, integrations, custom systems).
- **Stack:** static HTML/CSS/JS on GitHub Pages (`main` deploys), one Cloudflare Worker for `/api/*`, Python generators in `tools/`, Playwright checks in `qa/`.
- **Repo:** `deepdell/deepdell.com`. The owner owns the repo and has authorised changes through the connected GitHub app.
- **Branches:** `main` is live. `claude/brand-guidelines` holds the two documentation files not yet merged (this file is added to it too).

## 2. Rules the owner has set (follow exactly)

1. **Never push or merge to `main` until `bash qa/predeploy.sh` passes, and only when the owner says "Deploy".** Work on a branch otherwise.
2. Report gate results honestly: list WARN items and what was not tested. A check cannot prove a site is unhackable.
3. After deploying, run `python3 qa/security.py --live` and wait for the "DEEPDELL Production QA" workflow to pass. Report the result.
4. Look at screenshots in `qa/out/` for changed pages before deploying.
5. **Never edit generated files** (`/fr /de /es /it /ar /ms /id`, `pricing.html`, `support.html`, tool pages, `blog/*.html`, sitemaps). Edit sources and run the generators.
6. Every visible string lives in the HTML so it can be translated. New strings need translations in all 7 languages.
7. Bump the `?v=` asset version when `script.js`, `site.css` or other shared assets change (currently `20261128g`).
8. **No specific client or project names** anywhere. No invented statistics, testimonials or awards. Skills and outcomes only.
9. Brand: dark navy, cyan `#24e4f2`, Manrope text, DM Mono labels, plain English.
10. **Digital cards are private.** Generate with `tools/digital_card.py` into `~/deepdell-private-cards/`, deliver to the owner, never commit, publish or link them. Always ask for the person's details first. Always bilingual (English plus Arabic, Malay or German). Single status-size card, not front and back.
11. Blog: only add a post when the owner gives a topic. Follow `docs/blog-guide.md`.
12. Do not create a pull request unless asked.

## 3. Owner preferences observed

- Short, direct replies. Plain English. Action over discussion; the owner often says "Deploy" or "Fix and deploy" when ready.
- Wants everything responsive on all market devices, with strong UI/UX and brand consistency, before each deploy.
- Default currency USD or GBP (never PKR by default); PKR stays selectable.
- Wants local-currency equivalents on pricing, budget-friendly plans, and a custom advanced option.
- Likes engagement features (tools, a light game) and a strong blog for SEO.
- Pronouns are not stated: use they/them if needed.

## 4. Where things are

Full map in `docs/project-documentation.md` section 3. Quick pointers:

| Need | Location |
|---|---|
| Prices, plans, currencies | `tools/pricing.json` then `tools/gen_pages.py` |
| Tool pages and game | `tools/gen_tools.py`, `tools.js`, `arcade.js` |
| Blog | `blog/posts/*.md`, `tools/gen_blog.py`, `docs/blog-guide.md` |
| Translations | `i18n/*.json`, `tools/i18n_extract.py`, `tools/i18n_build.py`, `tools/i18n_review.py` |
| Contact API | `worker/contact.js`, `wrangler.toml` |
| Gate | `qa/predeploy.sh`, `qa/security.py`, `qa/responsive.js`, `qa/production.spec.js` |
| Digital cards | `tools/digital_card.py`, `.claude/skills/digital-card/SKILL.md` |
| Brand | `docs/brand-guidelines.md` |

Rebuild everything:

```bash
python3 tools/gen_pages.py && python3 tools/gen_tools.py && python3 tools/gen_blog.py && python3 tools/i18n_extract.py && python3 tools/i18n_build.py
```

## 5. Current state

- Live `main` includes: eight-language site with Arabic RTL, animated design, services and support pages, pricing with local currencies, early sign-up pop-up, 8 free tools, Cart Dash and Commerce Reset games, blog (5 posts) in the main menu, security and responsive gate with CI, private card tool.
- Not yet on `main`: `docs/brand-guidelines.md`, `docs/project-documentation.md`, `docs/HANDOFF.md` (branch `claude/brand-guidelines`).
- Last gate: security passed with 0 failures. Live security check showed 8 warnings, mainly missing security headers. Responsive check passed with warnings: small text under 10 px on a few pages and touch controls under 40 px on UTM builder and SEO preview.

## 6. Open items

**Needs the owner**
1. Cloudflare proxy and security headers (HSTS, CSP, nosniff, referrer, permissions, frame).
2. GitHub Pages "Enforce HTTPS" (http does not redirect).
3. Web3Forms captcha.
4. Choose a mailing-list tool.
5. Confirm pricing, promises (cancel any time, free discovery call), purchasing-power discounts and PKR.
6. Native-speaker review of Arabic, Malay, Indonesian (`docs/translation-review/*.csv`).
7. Submit sitemap to Google Search Console.
8. Fact-check the Shopify Plus post.
9. Supply official social profile links.
10. Approve the brand guidelines.

**Can be done by the assistant (offered, not requested)**
- Fix the remaining small-text and tap-target warnings.
- SRI or local hosting for the cdnjs script on `contact-card.html`.
- `docs/cloudflare-security-headers.md` guide.
- Referral `ref` tracking for partner codes.
- Welcome email as contact-form auto-reply, and translate the form success message into 7 languages.
- Arabic, Malay and German versions of the email and welcome templates.

## 7. Secrets and private data

- Never store secret values in the repo or in documents. GitHub secrets used: `CLOUDFLARE_API_TOKEN`, `WEB3FORMS_ACCESS_KEY`.
- Private card files and personal contact details are outside the repo by design. Do not copy them into docs, commits or the site. If a card is needed again, ask the owner for the details.

## 8. Copy-paste starter prompt for a new session

> I am continuing work on the DEEPDELL website (repo `deepdell/deepdell.com`). Read `CLAUDE.md`, `docs/HANDOFF.md`, `docs/project-documentation.md` and `docs/brand-guidelines.md` first. Follow the deploy rule: work on a branch, run `bash qa/predeploy.sh`, and merge to `main` only when I say "Deploy". Never edit generated files. No client names, no invented statistics. Today I want to: [your task].

## 9. Starting checklist for the next session

- [ ] Clone or open the repo and check `git status` and the current branch.
- [ ] Confirm whether `claude/brand-guidelines` was merged; if not, ask before merging.
- [ ] Run `bash qa/predeploy.sh --quick` to confirm the baseline.
- [ ] Ask the owner what to do first; do not start the "can be done" items without a request.
