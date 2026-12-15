---
title: "Magento to Shopify Migration Checklist: 30 Key Steps"
description: "A practical Magento to Shopify migration checklist covering data, URL redirects, integrations, testing, launch day and the first month after."
date: 2026-12-15
category: Shopify
tags: [shopify, migration, magento, technical seo]
keywords: [magento to shopify migration, magento migration checklist, shopify redirects, replatforming]
faq:
  - q: "What is the most important step for SEO in a Magento to Shopify migration?"
    a: "Mapping old URLs to new ones with 301 redirects. Shopify uses its own URL folders, so almost every Magento address changes."
  - q: "Can customer passwords move from Magento to Shopify?"
    a: "No. Passwords are encrypted and cannot be transferred. Customer records can move, but shoppers sign in to the new store in a different way."
  - q: "When is the best time to migrate?"
    a: "Choose your quietest trading period and leave several weeks before any peak season, so problems can be fixed while traffic is low."
---
A Magento to Shopify migration goes wrong for predictable reasons: missing redirects, forgotten extensions and too little testing. This checklist puts the work in a sensible order, so search traffic, customer data and daily operations survive the move. It is written for store owners and the technical teams who support them.

## Phase 1: Audit before you move anything

Start by learning what the current store really does. Old Magento stores collect features nobody remembers.

1. Export a full list of products, categories, CMS pages and blog posts.
2. List every installed extension and write down what it does in plain words.
3. List every connected system: ERP, stock, shipping, email, payments and marketplaces.
4. Record custom rules for pricing, tax, shipping and customer groups.
5. Export top landing pages and queries from Google Search Console for the last 12 months.
6. Save a baseline: organic sessions, conversion rate, average order value and page speed.

For each extension choose one of four outcomes: use a standard Shopify feature, use an app, build something custom, or drop it. Dropping features is often the biggest saving in the project.

## Phase 2: Plan the data

Magento and Shopify organise products differently, so a direct copy rarely works.

| Magento item | Shopify equivalent | What to check |
|---|---|---|
| Simple product | Product | SKU, barcode, weight |
| Configurable product | Product with variants | Number of options and variants |
| Bundle or grouped product | Bundle app or custom build | Stock and price rules |
| Attribute | Metafield or option | Filters and product page display |
| Category | Collection | Manual or automatic rules |
| Customer group | Customer tag or B2B catalog | Pricing logic |
| Store view | Market or separate store | Language, currency and domain |

7. Clean the data first. Remove dead products, duplicate customers and test orders.
8. Decide how many years of orders you need for support, returns and accounting.
9. Plan for customer passwords. They cannot be transferred, so draft the message customers will receive.
10. Run a small trial import with your most complicated products, not your simplest ones.
11. Check a sample by hand: prices, images, variants, stock and translations.

## Phase 3: Protect your search traffic

This is where most traffic is lost. Shopify places products under `/products/` and collections under `/collections/`, so almost every address will change.

12. Crawl the old site and combine the result with Search Console and analytics data.
13. Map each old URL to its closest new page. Avoid sending everything to the homepage.
14. Include old redirects, so chains become a single step.
15. Move page titles, meta descriptions, headings and useful category text.
16. Keep image alt text and check product structured data on the new theme.
17. Decide what happens to filtered and paginated Magento URLs.

You can check titles and descriptions with our [SEO and social preview tool](/seo-preview.html), and create test markup with the [schema markup generator](/schema-generator.html). Google also publishes its own [guide to site moves with URL changes](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes), which is worth reading before launch.

## Phase 4: Build and test

18. Build the theme for phones first and keep the number of apps low.
19. Rebuild integrations against Shopify's APIs and test what happens when the other system is offline. Our [ERP integration page](/erp-integration.html) explains the main options.
20. Set up payments, shipping rates and taxes for every country you sell to.
21. Place real test orders: discount, gift card, mixed basket, refund, partial refund and cancelled payment.
22. Test on slow mobile connections and older phones.
23. Check analytics, consent and conversion tracking before launch, not after. Our [UTM tracking guide](/blog/utm-tracking-guide-for-online-stores.html) helps keep campaign data clean.

## Phase 5: Launch day

24. Freeze content and product changes on the old store.
25. Run the final sync of customers, orders and stock.
26. Import redirects and test your most valuable pages one by one.
27. Switch the domain, place a live order and refund it.
28. Submit the new sitemap in Search Console.

Keep the old store available privately for a while. You will need it to answer questions about old orders and missing content.

## Phase 6: The first month

29. Check crawl errors and missing pages daily for the first two weeks, then weekly.
30. Compare sales, conversion and organic traffic with your baseline.

Some ranking movement is normal while search engines process the change. A steady fall on one group of pages usually points to missing redirects or lost content, and both can be fixed.

## Common mistakes to avoid

- **Copying everything.** A migration is the best chance you will get to simplify.
- **Redirecting to the homepage.** It frustrates customers and wastes the value of the old page.
- **Launching before peak season.** Leave time to repair problems calmly.
- **Testing only the happy path.** Refunds, failed payments and stock errors need testing too.
- **Forgetting customers.** Tell them what is changing and how to sign in.

## Short checklist

- Audit finished and every extension has an outcome
- Data map approved and trial import checked
- URL map complete for all pages with traffic or links
- Payments, tax, shipping and integrations tested with real scenarios
- Final sync, redirects, domain and sitemap done on launch day
- Daily checks planned for the first two weeks

If you would like help with any phase, see our [Magento to Shopify migration service](/magento-to-shopify-migration.html) or [contact us](/contact.html) with your store URL.
