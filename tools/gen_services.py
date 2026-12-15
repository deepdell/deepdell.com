#!/usr/bin/env python3
"""Generate the specialist service pages (English only, like the blog).

  python3 tools/gen_services.py    # rewrite the pages listed in PAGES
  python3 tools/i18n_build.py      # refresh the sitemap

Header, footer and head tags are copied from data.html. These pages are not translated:
tools/i18n_build.py and tools/i18n_extract.py skip every slug in EN_ONLY.
Copy rules: general expertise only, no client names, no invented figures or results.
Platform facts were checked against Shopify's help centre on 2026-12-15; recheck when plans change.
"""
import os, re, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_pages import page_from_template, e, ROOT, SITE

PAGES = [
    dict(
        slug='magento-to-shopify-migration', crumb='Magento to Shopify Migration',
        title='Magento to Shopify Migration Services | DEEPDELL',
        desc='Magento to Shopify migration with products, customers, orders, URL redirects and integrations planned, tested and launched with SEO protected.',
        h1=('Magento to Shopify migration', 'planned to protect your search traffic.'),
        lead='We move catalogues, customers, orders, content and integrations from Magento or Adobe Commerce to Shopify, with every important URL mapped before launch.',
        sections=[
            ('WHAT WE MOVE', 'What a Magento migration covers', 'A migration is more than a product import. These are the six areas we plan, move and test.', [
                ('01 / CATALOGUE', 'Products and variants', 'Configurable, bundled and grouped products do not map one to one. We redesign them as Shopify products, variants, metafields and bundles.'),
                ('02 / CUSTOMERS', 'Customers and groups', 'Customer records, addresses, tags and group pricing logic. Passwords cannot be transferred, so we plan the sign-in change and the customer message.'),
                ('03 / ORDERS', 'Order history', 'Past orders for support, returns and reporting, with the fields your team really uses.'),
                ('04 / SEARCH', 'URLs and redirects', 'Every indexed URL mapped to its closest new page with a 301 redirect, plus titles, descriptions and structured data.'),
                ('05 / SYSTEMS', 'Extensions and integrations', 'Each Magento extension is kept, replaced by a Shopify feature or app, rebuilt, or retired. ERP, stock and payment links are rebuilt and tested.'),
                ('06 / STOREFRONT', 'Theme and content', 'A fast Shopify theme, CMS pages, blog content, menus and filters rebuilt for phones first.'),
            ]),
            ('HOW IT WORKS', 'Our migration process', 'The old store keeps selling until the new one is proven.', [
                ('STEP 1', 'Audit', 'We list extensions, integrations, data quality, top landing pages and custom rules, then agree what moves and what goes.'),
                ('STEP 2', 'Map', 'A field map for data and a URL map for search. Both are reviewed by you before any import.'),
                ('STEP 3', 'Trial import', 'A sample import shows problems early, when they are cheap to fix.'),
                ('STEP 4', 'Build', 'Theme, integrations, payments, shipping and tax are configured and tested with real order scenarios.'),
                ('STEP 5', 'Launch', 'Final data sync, redirects live, domain switched, sitemap submitted and checkout tested with live payments.'),
                ('STEP 6', 'Watch', 'We monitor crawl errors, rankings, conversion and order flow after launch and fix what appears.'),
            ]),
        ],
        table=('MAGENTO VS SHOPIFY', 'What changes when you move', ['Area', 'Magento', 'Shopify'], [
            ['Hosting and security', 'You or your host manage servers and patches', 'Hosted and maintained by Shopify'],
            ['URL structure', 'Flexible paths', 'Fixed folders such as /products/ and /collections/, so redirects are essential'],
            ['Checkout', 'Open code', 'Changed through extensions and Functions'],
            ['Custom features', 'Modules on your server', 'Apps, Functions and metafields'],
            ['Multiple stores', 'Websites and store views', 'Shopify Markets, or extra stores on Plus'],
        ]),
        faq=[
            ('How long does a Magento to Shopify migration take?', 'It depends on catalogue complexity, custom features and integrations. A simple store can take weeks; a store with ERP links and custom pricing takes months. We give a dated plan after the audit.'),
            ('Will I lose my Google rankings?', 'Some movement is normal after any platform change. Complete 301 redirects, matching content and a clean sitemap reduce the risk. Nobody can honestly guarantee rankings.'),
            ('Can customer passwords be moved?', 'No. Passwords are encrypted and cannot be transferred. Customers sign in to the new store in a different way, so we plan a clear message before launch.'),
            ('Do I need Shopify Plus?', 'Not always. Plus makes sense for customised checkout, several stores or advanced B2B. We recommend the smallest plan that covers your needs.'),
            ('Can my Magento store stay live during the work?', 'Yes. The new store is built separately, then a final sync moves recent customers and orders just before the switch.'),
            ('What happens to my Magento extensions?', 'We review each one. Many are replaced by standard Shopify features, some by apps, and a few need a custom build.'),
        ],
        links=[('/blog/magento-to-shopify-migration-checklist.html', 'Read the migration checklist'), ('/shopify-plus.html', 'Shopify Plus development')],
        cta=('Planning a move from Magento?', 'Send us your store URL and a list of integrations. We will tell you what is simple, what is risky and what to do first.')),
    dict(
        slug='shopify-b2b-wholesale', crumb='Shopify B2B & Wholesale',
        title='Shopify B2B & Wholesale Store Development | DEEPDELL',
        desc='Shopify B2B development: company accounts, wholesale catalogs, customer pricing, payment terms, quick ordering and ERP integration for trade buyers.',
        h1=('Shopify B2B and wholesale', 'built around your trade buyers.'),
        lead='We set up company accounts, price lists, payment terms and fast reordering, then connect them to the systems your sales team already uses.',
        sections=[
            ('WHAT WE BUILD', 'Shopify B2B features we set up', 'Use standard Shopify features first, and custom work only where your business is truly different.', [
                ('01 / ACCOUNTS', 'Companies and locations', 'Company profiles with several buyers, delivery locations, permissions and tax settings.'),
                ('02 / PRICING', 'Catalogs and price lists', 'Trade pricing, volume breaks, minimum quantities and case packs for each group of buyers.'),
                ('03 / TERMS', 'Payment terms', 'Net terms, invoices and saved cards, with clear rules on who can buy on account.'),
                ('04 / ORDERING', 'Quick order and reorder', 'Bulk order lists, SKU search and repeat orders, so buyers spend less time on each purchase.'),
                ('05 / SALES TEAM', 'Draft orders and approvals', 'Sales staff create orders for customers, and large or unusual orders wait for review.'),
                ('06 / SYSTEMS', 'ERP and stock links', 'Accounts, prices, stock and orders kept in step with your ERP or accounting system.'),
            ]),
        ],
        table=('PLANS', 'Do you need Shopify Plus for B2B?', ['Feature', 'Basic, Grow, Advanced', 'Shopify Plus'], [
            ['Company profiles', 'Yes', 'Yes'],
            ['Net payment terms', 'Yes', 'Yes'],
            ['Active B2B market catalogs', 'Up to 3', 'Unlimited'],
            ['Catalog assigned directly to one company', 'No', 'Yes'],
            ['Deposits and partial payments', 'No', 'Yes'],
        ], 'Based on <a href="https://help.shopify.com/en/manual/b2b/getting-started/plan-features" rel="noopener" target="_blank">Shopify\'s B2B plan comparison</a>, checked in December 2026. Plans change, so confirm before you decide.'),
        more=[('ONE STORE OR TWO', 'Blended or separate wholesale store?', 'Both work. The right answer depends on how different your trade business is.', [
            ('BLENDED', 'One store for both', 'Retail and trade share products, stock and theme. Trade buyers see their prices after signing in. This is simpler to run.'),
            ('SEPARATE', 'A dedicated trade store', 'A separate store suits a different catalogue, brand, legal entity or operations team. It means more work for every change.'),
            ('OUR ADVICE', 'Start blended', 'Begin with one store unless a clear business reason says otherwise. Splitting later is possible; running two stores too early is costly.'),
        ])],
        faq=[
            ('Is Shopify B2B only for Shopify Plus?', 'No. Core B2B features work on Basic, Grow, Advanced and Plus. Plus adds unlimited market catalogs, catalogs for a single company, deposits and partial payments.'),
            ('Can each customer have their own prices?', 'Yes. On Plus, a catalog can be assigned directly to one company. On other plans, pricing is set through a limited number of market catalogs.'),
            ('Can trade buyers pay on invoice?', 'Yes. You can give approved companies net payment terms, and track what is due from the order.'),
            ('Can B2B and retail run in one store?', 'Yes. A blended store shows retail prices to the public and trade prices to signed-in company buyers.'),
            ('Can it connect to our ERP?', 'Yes. Customers, prices, stock and orders can be synchronised through Shopify APIs. The ERP normally stays the master for prices and credit.'),
            ('Can we move from a separate wholesale portal?', 'Yes. We map accounts, price lists and order history, then move buyers in groups so support stays manageable.'),
        ],
        links=[('/erp-integration.html', 'Shopify ERP integration'), ('/shopify-plus.html', 'Shopify Plus development')],
        cta=('Still taking trade orders by email?', 'Tell us how your buyers order today. We will map the shortest path to self-service.')),
    dict(
        slug='payment-gateway-integration', crumb='Payment Gateway Integration',
        title='Payment Gateway Integration for Shopify & GCC | DEEPDELL',
        desc='Payment gateway integration for online stores in the UAE, Saudi Arabia, GCC, UK and Europe: cards, mada, KNET, wallets and pay-later options.',
        h1=('Payment gateway integration', 'for the way your customers pay.'),
        lead='We connect, test and fix payment gateways for Shopify and custom stores, including the local methods shoppers expect in the GCC, UK and Europe.',
        sections=[
            ('WHAT WE DO', 'Payment integration services', 'From a first gateway to a clean-up of five, we cover the full path from checkout to bank account.', [
                ('01 / SELECT', 'Gateway selection', 'We compare country support, local methods, currencies, settlement time, fees and platform fit for your business.'),
                ('02 / CONNECT', 'Setup and integration', 'Gateway apps, hosted pages and API integrations, with keys stored safely on the server.'),
                ('03 / LOCAL', 'Local payment methods', 'mada in Saudi Arabia, KNET in Kuwait, pay-later services such as Tabby and Tamara, and wallets such as Apple Pay.'),
                ('04 / SECURE', '3-D Secure and fraud rules', 'Authentication, risk rules and review steps that stop fraud without blocking good customers.'),
                ('05 / RECONCILE', 'Refunds and reconciliation', 'Payouts, fees, refunds and disputes matched to orders, so finance can close the month.'),
                ('06 / REPAIR', 'Failed payment fixes', 'We trace declined payments, missing orders and webhook errors to their cause and fix them.'),
            ]),
        ],
        table=('GCC PAYMENTS', 'Local methods to plan for', ['Market', 'Local method', 'Also consider'], [
            ['Saudi Arabia', 'mada', 'Apple Pay, Tabby, Tamara, international cards'],
            ['UAE', 'International cards', 'Apple Pay, Tabby, Tamara, cash on delivery'],
            ['Kuwait', 'KNET', 'International cards, Apple Pay'],
            ['Qatar', 'NAPS', 'International cards'],
            ['Oman', 'OmanNet', 'International cards'],
            ['Bahrain', 'Benefit', 'International cards'],
        ], 'Support differs by gateway, business licence and store platform. Always confirm with the provider before signing.'),
        more=[('HOW IT WORKS', 'How we integrate a gateway', 'Payments deserve more testing than any other part of a store.', [
            ('STEP 1', 'Choose and apply', 'Shortlist two or three providers and prepare the documents each one asks for.'),
            ('STEP 2', 'Integrate and test', 'Test success, decline, cancelled, refund, partial refund and slow network cases on real phones.'),
            ('STEP 3', 'Launch and monitor', 'Go live with a small real payment, check the payout, then watch approval rates by method and market.'),
        ])],
        faq=[
            ('Which payment gateway is best for the UAE?', 'There is no single best one. Compare your licence type, currencies, local methods, fees and settlement time. Common names to review include Tap, Telr, Checkout.com, Stripe, PayTabs and Amazon Payment Services.'),
            ('Can a Saudi store accept mada on Shopify?', 'Yes, through a third-party gateway that supports both mada and Shopify. Check that the provider accepts your business registration.'),
            ('Is Shopify Payments available in the UAE?', 'Shopify publishes UAE support for Shopify Payments, but eligibility has limits. Check your own admin or ask Shopify before you plan around it.'),
            ('Can I use more than one gateway?', 'Often, yes. Many stores combine a card gateway with a pay-later service. Too many options can confuse shoppers, so add each one for a reason.'),
            ('Do you handle card data?', 'No. Card details stay with the payment provider through its hosted fields or page. This keeps your compliance work smaller.'),
            ('Why do orders show as paid but never arrive?', 'Usually a missed webhook or a customer who closed the page before returning. We add server-side confirmation and a regular reconciliation check.'),
        ],
        links=[('/blog/gcc-payment-gateways-guide.html', 'Read the GCC payment guide'), ('/profit-calculator.html', 'Calculate profit after payment fees')],
        cta=('Losing orders at the payment step?', 'Tell us your platform, countries and current gateway. We will suggest the most practical fix.')),
    dict(
        slug='erp-integration', crumb='ERP Integration',
        title='Shopify ERP Integration Services: Odoo, SAP & More | DEEPDELL',
        desc='Shopify ERP integration for orders, stock, prices, customers and invoices. Reliable two-way sync with error handling, alerts and daily reconciliation.',
        h1=('Shopify ERP integration', 'your team can trust.'),
        lead='We connect Shopify with your ERP so orders, stock, prices and invoices agree, and someone is told the moment they do not.',
        sections=[
            ('WHAT WE SYNC', 'What an ERP integration connects', 'Each type of data needs one clear owner. We agree that first, then build the flow.', [
                ('01 / ORDERS', 'Orders to ERP', 'Paid orders, taxes, discounts, shipping and refunds posted in the format finance needs.'),
                ('02 / STOCK', 'Inventory to store', 'Available stock by location, with safety buffers to prevent overselling.'),
                ('03 / PRODUCTS', 'Products and prices', 'SKUs, barcodes, descriptions and price lists, with a clear split between ERP data and marketing content.'),
                ('04 / CUSTOMERS', 'Customers and companies', 'Retail customers and B2B accounts matched without duplicates.'),
                ('05 / FULFILMENT', 'Shipping and returns', 'Tracking numbers, partial shipments and returns flow back to the customer and to support.'),
                ('06 / FINANCE', 'Invoices and payouts', 'Payouts, fees and invoices matched to orders for faster month-end work.'),
            ]),
        ],
        table=('OPTIONS', 'Connector, middleware or custom?', ['Approach', 'Best for', 'Watch out for'], [
            ['Ready-made connector', 'Standard processes and one store', 'Limited control over unusual rules'],
            ['Middleware platform', 'Several systems and frequent changes', 'Monthly cost and another tool to manage'],
            ['Custom integration', 'Complex pricing, tax or fulfilment rules', 'Needs monitoring and an owner'],
        ], 'We recommend the simplest option that covers your real rules, even when that is an off-the-shelf connector.'),
        more=[('RELIABILITY', 'What makes a sync reliable', 'Most integrations work on day one. These habits keep them working.', [
            ('QUEUE', 'Nothing gets lost', 'Events are stored first and processed after, so a short ERP outage does not lose orders.'),
            ('SAFE RETRY', 'No duplicates', 'Each message has an ID. Sending it twice does not create a second order.'),
            ('RECONCILE', 'Daily checks', 'Order counts, totals and stock are compared every day, and differences are reported to a person.'),
        ])],
        faq=[
            ('Which ERP systems can connect to Shopify?', 'Any ERP with an API, database access or file exchange can usually be connected. Common examples are Odoo, SAP Business One, Microsoft Dynamics 365 and NetSuite.'),
            ('Should stock sync in real time?', 'Fast-selling products benefit from near real-time updates. For slower catalogues, a sync every few minutes is often enough and easier to run.'),
            ('Which system should be the master?', 'Usually the ERP owns stock, cost and prices, while Shopify owns online content, checkout and customer experience. We write this down for every field.'),
            ('What happens when the ERP is offline?', 'Orders wait in a queue and are sent when it returns. The store keeps selling, with stock buffers to limit the risk.'),
            ('Can you fix an existing integration?', 'Yes. We start with logs and a comparison of both systems to find what is missing, duplicated or delayed.'),
            ('How is the integration supported after launch?', 'We set up alerts and documentation, and can maintain it under a monthly support plan.'),
        ],
        links=[('/automation.html', 'Dashboards and automation'), ('/shopify-b2b-wholesale.html', 'Shopify B2B and wholesale')],
        cta=('Are your store and ERP telling different stories?', 'Tell us which systems you use and where the numbers disagree. We will outline the fix.')),
]
# Career record supplied by the owner. Keep it anonymous: no personal, employer or client names.
# The same block is in index.html, services.html and shopify-plus.html; change all four together.
EXPERIENCE = '<section class="section-pad"><div class="section-kicker">EXPERIENCE</div><div class="section-heading"><h2>The experience behind the work</h2><p>The career record of DEEPDELL\'s lead consultant, built with agencies and online brands.</p></div><div class="page-grid g4"><article class="page-card"><h3>10+ years</h3><p>Hands-on work in e-commerce development, operations and growth.</p></article><article class="page-card"><h3>35+ payment gateways</h3><p>Integrated for online stores in different countries and currencies.</p></article><article class="page-card"><h3>24+ store migrations</h3><p>Online stores moved to a new platform.</p></article><article class="page-card"><h3>11 countries</h3><p>E-commerce work across the UK, USA, Canada, five EU countries, the UAE, Pakistan and Japan.</p></article></div><p class="plan-note">Industries include sports equipment and motorcycle gear. Projects are led by a PMP-certified project manager.</p></section>'
EN_ONLY = [p['slug'] + '.html' for p in PAGES]


def grid(sec):
    kick, h2, intro, cards = sec
    body = ''.join('<article class="page-card"><span class="card-code">%s</span><h3>%s</h3><p>%s</p></article>' % (e(a), e(b), e(c)) for a, b, c in cards)
    return ('<section class="section-pad"><div class="section-kicker">%s</div><div class="section-heading"><h2>%s</h2><p>%s</p></div><div class="page-grid">%s</div></section>'
            % (e(kick), e(h2), e(intro), body))


def table(t):
    kick, h2, head, rows = t[:4]
    note = '<p class="plan-note">%s</p>' % t[4] if len(t) > 4 else ''  # trusted HTML written above
    return ('<section class="section-pad"><div class="section-kicker">%s</div><div class="section-heading"><h2>%s</h2></div><div class="post-table" tabindex="0" role="region" aria-label="%s"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>%s</section>'
            % (e(kick), e(h2), e(h2), ''.join('<th scope="col">%s</th>' % e(h) for h in head),
               ''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % e(c) for c in r) for r in rows), note))


def build(p):
    url = '%s/%s.html' % (SITE, p['slug'])
    faq = ''.join('<article class="page-card"><h3>%s</h3><p>%s</p></article>' % (e(q), e(a)) for q, a in p['faq'])
    links = ''.join('<a class="text-link" href="%s">%s <span class="cta-arrow" aria-hidden="true"></span></a> ' % (h, e(t)) for h, t in p['links'])
    main = ('<main><section class="page-hero section-pad"><div><div class="breadcrumbs"><a href="/">DEEPDELL</a><span>/</span><a href="services.html">Services</a><span>/</span><span>%s</span></div>'
            '<h1>%s <em>%s</em></h1><p>%s</p></div></section>%s%s%s'
            '<section class="section-pad"><div class="section-kicker">QUESTIONS</div><div class="section-heading"><h2>Common questions</h2></div><div class="page-grid">%s</div>'
            '<p class="svc-links">%s</p><div class="cta-strip"><div><h2>%s</h2><p>%s</p></div><a class="btn primary" href="contact.html">Start a project <span class="cta-arrow" aria-hidden="true"></span></a></div></section></main>'
            % (e(p['crumb']), e(p['h1'][0]), e(p['h1'][1]), e(p['lead']), ''.join(map(grid, p['sections'])), table(p['table']),
               ''.join(map(grid, p.get('more', []))) + EXPERIENCE, faq, links, e(p['cta'][0]), e(p['cta'][1])))
    svc = {"@context": "https://schema.org", "@type": "Service", "name": p['crumb'], "serviceType": p['crumb'], "url": url, "description": p['desc'],
           "provider": {"@type": "Organization", "@id": SITE + "/#organization", "name": "DEEPDELL", "url": SITE + "/"}}
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "DEEPDELL", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Services", "item": SITE + "/services.html"},
        {"@type": "ListItem", "position": 3, "name": p['crumb']}]}
    fq = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in p['faq']]}
    out = page_from_template(p['title'], p['desc'], url, main, [svc, bc])
    out = re.sub(r'\n*<!-- i18n:head -->.*?<!-- /i18n:head -->\n*', '\n', out, flags=re.S)  # English only: no alternates
    out = re.sub(r'<!-- i18n:switch -->.*?<!-- /i18n:switch -->', '', out, flags=re.S)
    out = out.replace('</head>', '<script type="application/ld+json">%s</script></head>' % json.dumps(fq, ensure_ascii=False, separators=(',', ':')), 1)
    open(os.path.join(ROOT, p['slug'] + '.html'), 'w', encoding='utf-8').write(out)
    print('%-34s %4d words' % (p['slug'], len(re.sub(r'<[^>]+>', ' ', main).split())))


if __name__ == '__main__':
    for p in PAGES:
        build(p)
