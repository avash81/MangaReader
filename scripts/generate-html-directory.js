#!/usr/bin/env node
/**
 * generate-html-directory.js
 * Generates E:\Manga\directory.html (https://www.managaa.website/directory)
 * so search crawlers (Googlebot, Bingbot, Bravebot, AI bots) and visitors
 * have direct crawlable <a href="/manga/<slug>"> links to all 1,061 series
 * without relying solely on XML sitemap processing.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.join(__dirname, '..');
const appJsCode = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');

const domMock = {
  document: {
    title: '',
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} } }),
    head: { appendChild() {} },
    body: { appendChild() {} }
  },
  navigator: { userAgent: 'NodeDirGen', serviceWorker: { register: () => Promise.resolve() } },
  location: { hash: '', search: '', pathname: '/', hostname: 'localhost' },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  setTimeout, clearTimeout,
  setInterval: () => {}, clearInterval: () => {},
  addEventListener: () => {}, removeEventListener: () => {},
  console
};
domMock.globalThis = domMock;
domMock.window = domMock;
const sandbox = vm.createContext(domMock);
new vm.Script(appJsCode + '\n;globalThis.MANGA_DATABASE = MANGA_DATABASE;').runInContext(sandbox);
const db = sandbox.MANGA_DATABASE || [];

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Group by format (Manga, Manhwa, Manhua, Light Novel, etc.) sorted alphabetically
const byType = new Map();
for (const m of db) {
  const type = (m.type || 'Manga').trim();
  if (!byType.has(type)) byType.set(type, []);
  byType.get(type).push(m);
}
const typeOrder = ['Manga', 'Manhwa', 'Manhua', 'Light Novel', 'One-Shot'];
const sortedTypes = [...byType.keys()].sort((a, b) => {
  const ia = typeOrder.indexOf(a);
  const ib = typeOrder.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
});

const sectionsHtml = sortedTypes.map(type => {
  const list = [...byType.get(type)].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  const secId = type.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const itemsHtml = list.map(m => {
    const slug = encodeURIComponent(m.slug || m.id);
    const ch = m.totalChapters || (typeof m.chapters === 'number' ? m.chapters : (Array.isArray(m.chapters) ? m.chapters.length : 0));
    return `<li><a href="/manga/${slug}">${esc(m.title)}</a> <span style="opacity:.7;font-size:.85em;">(${esc(m.demographic || 'General')}${ch > 0 ? ` • ${ch} ch` : ''})</span></li>`;
  }).join('\n          ');
  return `      <section id="sec-${secId}" style="margin-top:24px;">
        <h2>${esc(type)} Series (${list.length})</h2>
        <ul style="columns: 2 280px; column-gap: 24px; line-height: 1.7; padding-left: 20px;">
          ${itemsHtml}
        </ul>
      </section>`;
}).join('\n');

const jumpLinksHtml = sortedTypes.map(t => {
  const secId = t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `<a href="#sec-${secId}" style="margin-right:12px;">${esc(t)} (${byType.get(t).length})</a>`;
}).join(' • ');

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'CollectionPage',
      '@id': 'https://www.managaa.website/directory#page',
      name: `Complete A–Z Manga, Manhwa & Webtoon Directory (${db.length} Series) | Managaa`,
      url: 'https://www.managaa.website/directory',
      inLanguage: 'en',
      description: `Browse the complete A-Z catalog of all ${db.length} manga, manhwa, manhua, and light novel series indexed on Managaa.`
    },
    {
      '@type': 'BreadcrumbList',
      '@id': 'https://www.managaa.website/directory#breadcrumbs',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Managaa', item: 'https://www.managaa.website/' },
        { '@type': 'ListItem', position: 2, name: 'All Manga Directory', item: 'https://www.managaa.website/directory' }
      ]
    }
  ]
};

const html = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Manga &amp; Webtoon Directory A–Z (${db.length} Series) | Managaa</title>
  <meta name="description" content="Complete A-Z HTML directory of all ${db.length} curated manga, manhwa, manhua, and webtoon series available to explore and read free on Managaa.">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="https://www.managaa.website/directory">
  <link rel="alternate" hreflang="en" href="https://www.managaa.website/directory">
  <link rel="alternate" hreflang="x-default" href="https://www.managaa.website/directory">
  <link rel="sitemap" type="application/xml" title="Sitemap" href="https://www.managaa.website/sitemap.xml">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Managaa">
  <meta property="og:title" content="Manga &amp; Webtoon Directory A–Z (${db.length} Series) | Managaa">
  <meta property="og:description" content="Complete A-Z HTML directory of all ${db.length} curated manga, manhwa, manhua, and webtoon series available to explore and read free on Managaa.">
  <meta property="og:url" content="https://www.managaa.website/directory">
  <meta property="og:image" content="https://www.managaa.website/og-managaa.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Manga &amp; Webtoon Directory A–Z (${db.length} Series) | Managaa">
  <meta name="twitter:description" content="Complete A-Z HTML directory of all ${db.length} curated manga, manhwa, manhua, and webtoon series available to explore and read free on Managaa.">
  <meta name="twitter:image" content="https://www.managaa.website/og-managaa.png">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="stylesheet" href="/styles.css">
  <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2)}
  </script>
</head>
<body>
  <header class="header-glass">
    <div class="container header-container">
      <a href="/" class="brand-wrapper" aria-label="Managaa Home">
        <svg class="brand-icon-svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#c2410c"/><path d="M26 74 V28 L50 54 L74 28 V74" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div class="brand-title-group"><span class="brand-name">Managaa</span><div class="brand-sub">Manga Reader</div></div>
      </a>
      <nav class="desktop-nav" aria-label="Main Navigation">
        <a href="/" class="nav-item-btn">Home</a>
        <a href="/directory" class="nav-item-btn active">Directory A–Z</a>
        <a href="/about" class="nav-item-btn">About</a>
        <a href="/contact" class="nav-item-btn">Contact</a>
      </nav>
    </div>
  </header>
  <main class="container" style="padding: 32px 16px; max-width: 1080px;">
    <nav class="global-breadcrumb" aria-label="Breadcrumb" style="margin-bottom: 16px;">
      <a href="/">Managaa</a> / <span>All ${db.length} Series Directory</span>
    </nav>
    <article class="series-seo-guide">
      <h1>Complete A–Z Manga, Manhwa &amp; Webtoon Directory (${db.length} Titles)</h1>
      <p>Direct crawlable index of all <strong>${db.length}</strong> curated series on Managaa. Jump by format: ${jumpLinksHtml}</p>
${sectionsHtml}
    </article>
  </main>
  <footer class="site-footer">
    <div class="container footer-content">
      <div><b>Managaa</b> • Online Manga &amp; Webtoon Reader</div>
      <div class="footer-legal-links">
        <a href="/">Home</a> <span>•</span>
        <a href="/directory">All Manga A–Z</a> <span>•</span>
        <a href="/about">About</a> <span>•</span>
        <a href="/contact">Contact</a> <span>•</span>
        <a href="/privacy">Privacy Policy</a> <span>•</span>
        <a href="/terms">Terms of Service</a> <span>•</span>
        <a href="/dmca">DMCA</a> <span>•</span>
        <a href="/sitemap.xml">Sitemap</a>
      </div>
    </div>
  </footer>
</body>
</html>
`;

fs.writeFileSync(path.join(rootDir, 'directory.html'), html, 'utf8');
console.log(`Generated directory.html with ${db.length} series across ${sortedTypes.length} format sections.`);
