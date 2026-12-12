/**
 * generate-manga-pages.js
 * Generates individual SEO/GEO/AIO-optimized static HTML pages at /manga/<slug>.html
 * for all 1,061 manga, organized into 50 category-grouped batches.
 *
 * Usage:
 *   node scripts/generate-manga-pages.js --list-batches
 *   node scripts/generate-manga-pages.js --batch=1
 *   node scripts/generate-manga-pages.js --from=1 --to=10
 *   node scripts/generate-manga-pages.js --all
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.join(__dirname, '..');
const appJsCode = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
const templateHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const outDir = path.join(rootDir, 'manga');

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
  navigator: { userAgent: 'NodeGen', serviceWorker: { register: () => Promise.resolve() } },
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
new vm.Script(appJsCode + '\n;globalThis.MANGA_DATABASE = MANGA_DATABASE; globalThis.resolveOfficialPublisher = resolveOfficialPublisher;').runInContext(sandbox);
const db = sandbox.MANGA_DATABASE || [];

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Group manga by primary category (format + primary genre) so batches are category-coherent
function getCategoryKey(m) {
  const type = m.type || 'Manga';
  const genres = Array.isArray(m.genres) && m.genres.length ? m.genres[0] : 'General';
  return `${type}::${genres}`;
}

const sorted = [...db].sort((a, b) => getCategoryKey(a).localeCompare(getCategoryKey(b)));
const TOTAL_BATCHES = 50;
const batchSize = Math.ceil(sorted.length / TOTAL_BATCHES);
const batches = [];
for (let i = 0; i < TOTAL_BATCHES; i++) {
  const slice = sorted.slice(i * batchSize, (i + 1) * batchSize);
  if (slice.length > 0) batches.push({ batchNum: i + 1, items: slice });
}

// Build genre -> related links map for internal linking (SEO PageRank flow)
const byGenre = new Map();
for (const m of db) {
  for (const g of (m.genres || [])) {
    if (!byGenre.has(g)) byGenre.set(g, []);
    byGenre.get(g).push(m);
  }
}

function buildPageHtml(manga) {
  const slug = manga.slug || manga.id;
  const encSlug = encodeURIComponent(slug);
  const canonicalUrl = `https://www.managaa.website/manga/${encSlug}`;

  let pageTitle = `${manga.title} (${manga.type || 'Manga'}) — Official Guide & Chapters | Managaa`;
  if (pageTitle.length > 60) pageTitle = `${manga.title} — Guide & Chapters | Managaa`;
  if (pageTitle.length > 60) pageTitle = `${manga.title.slice(0, 46).trim()} | Managaa`;

  const rawSyn = (manga.synopsis || manga.description || `Explore ${manga.title} series guide, genres, and official publisher releases on Managaa.`).replace(/\s+/g, ' ').trim();
  const baseDesc = `${manga.title} (${manga.type || 'Manga'}) guide, chapter index & official publisher links on Managaa. ${rawSyn}`;
  let desc = baseDesc.slice(0, 155);
  if (baseDesc.length > 155) {
    const lastSpace = desc.lastIndexOf(' ');
    if (lastSpace > 120) desc = desc.slice(0, lastSpace);
  }

  const pub = typeof sandbox.resolveOfficialPublisher === 'function'
    ? sandbox.resolveOfficialPublisher(manga)
    : { publisherName: 'Official Publisher', publisherUrl: 'https://www.managaa.website/directory', anilistUrl: null };

  const rawCover = manga.coverUrl || 'https://www.managaa.website/og-managaa.png';
  const coverUrl = /^https?:\/\//i.test(rawCover) ? rawCover : `https://www.managaa.website/${rawCover.replace(/^\/+/, '')}`;
  const author = manga.author || 'Unknown';
  const artist = manga.artist || author;
  const genres = Array.isArray(manga.genres) && manga.genres.length ? manga.genres : ['Manga'];
  const totalCh = manga.totalChapters || (typeof manga.chapters === 'number' ? manga.chapters : (Array.isArray(manga.chapters) ? manga.chapters.length : 0));
  const rating = manga.rating || 4.5;

  // Related 4 titles from primary genre for crawlable internal links
  const pool = byGenre.get(genres[0]) || db;
  const related = pool.filter(x => x.id !== manga.id).slice(0, 4);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Book',
        '@id': `${canonicalUrl}#book`,
        name: manga.title,
        alternateName: manga.altTitle || undefined,
        image: coverUrl,
        description: desc,
        author: { '@type': 'Person', name: author },
        genre: genres.join(', '),
        aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(rating), bestRating: 5, worstRating: 1, ratingCount: 120 },
        inLanguage: 'en',
        url: canonicalUrl
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumbs`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Managaa Home', item: 'https://www.managaa.website/' },
          { '@type': 'ListItem', position: 2, name: `${manga.type || 'Manga'} Directory`, item: 'https://www.managaa.website/#directorySection' },
          { '@type': 'ListItem', position: 3, name: manga.title, item: canonicalUrl }
        ]
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        mainEntity: [
          {
            '@type': 'Question',
            name: `How many chapters does ${manga.title} have?`,
            acceptedAnswer: { '@type': 'Answer', text: `${manga.title} currently lists ${totalCh > 0 ? totalCh + ' chapters' : 'all indexed chapters'} on Managaa.` }
          },
          {
            '@type': 'Question',
            name: `Who is the author of ${manga.title}?`,
            acceptedAnswer: { '@type': 'Answer', text: `${manga.title} is written by ${author}${artist !== author ? ` and illustrated by ${artist}` : ''}.` }
          },
          {
            '@type': 'Question',
            name: `What genre is ${manga.title}?`,
            acceptedAnswer: { '@type': 'Answer', text: `${manga.title} is a ${manga.demographic || ''} ${manga.type || 'Manga'} featuring ${genres.join(', ')}.`.trim() }
          }
        ]
      }
    ]
  };

  let html = templateHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(pageTitle)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`);
  html = html.replace(/<link id="canonicalUrl" rel="canonical" href="[^"]*">/, `<link id="canonicalUrl" rel="canonical" href="${canonicalUrl}">`);
  html = html.replace(/<link id="hreflangEn" rel="alternate" hreflang="en" href="[^"]*">/, `<link id="hreflangEn" rel="alternate" hreflang="en" href="${canonicalUrl}">`);
  html = html.replace(/<link id="hreflangDefault" rel="alternate" hreflang="x-default" href="[^"]*">/, `<link id="hreflangDefault" rel="alternate" hreflang="x-default" href="${canonicalUrl}">`);
  html = html.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(pageTitle)}">`);
  html = html.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${canonicalUrl}">`);
  html = html.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(coverUrl)}">`);
  html = html.replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(pageTitle)}">`);
  html = html.replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(desc)}">`);
  html = html.replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${esc(coverUrl)}">`);
  html = html.replace(/<script(?:\s+id="[^"]*")?\s+type="application\/ld\+json">[\s\S]*?<\/script>/, `<script id="dynamic-series-jsonld" type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n  </script>`);

  // Pre-render visible SEO/GEO/AIO content inside #seriesSection and hide #directorySection initially
  html = html.replace('<section id="directorySection" class="section-block" aria-label="Manga Directory">', '<section id="directorySection" class="section-block" aria-label="Manga Directory" style="display:none;">');
  html = html.replace('<h1 id="catalogMainH1"', '<h2 id="catalogMainH1"');
  html = html.replace('Online Free</h1>', 'Online Free</h2>');

  const ssrSeriesHtml = `    <section id="seriesSection" class="section-block" style="display:block;" aria-label="${esc(manga.title)} Details">
      <div class="series-hero-card">
        <div class="series-poster-wrap">
          <img src="${esc(coverUrl)}" alt="${esc(manga.title)} ${esc(manga.type || 'Manga')} cover art" class="series-poster-img" width="240" height="340"/>
          <div class="series-poster-badge">★ ${rating} / 5 • ${esc(manga.demographic || 'General')}</div>
        </div>
        <div class="series-info-pane">
          <h1 class="series-hero-title">${esc(manga.title)} — ${esc(manga.type || 'Manga')} Guide &amp; Official Releases</h1>
          <p class="series-alt-title-line"><strong>Alt Title:</strong> ${esc(manga.altTitle || manga.title)} • <strong>Author:</strong> ${esc(author)} • <strong>Artist:</strong> ${esc(artist)} • <strong>Chapters:</strong> ${totalCh}</p>
          <p class="series-synopsis-text">${esc(rawSyn)}</p>
          <div class="series-genres-row">${genres.map(g => `<span class="genre-pill">${esc(g)}</span>`).join('')}</div>
          <div class="series-editorial-box" style="margin-top:14px;">
            <h2>Where to Read &amp; Series Information</h2>
            <p>${esc(manga.title)} is a ${esc(manga.demographic || 'general audience')} ${esc((manga.type || 'Manga').toLowerCase())} written by ${esc(author)}${artist !== author ? ` and illustrated by ${esc(artist)}` : ''}. Managaa indexes ${totalCh > 0 ? totalCh + ' serialized chapters' : 'this series'} and links directly to authorized digital editions.</p>
            <p><strong>Official Platform:</strong> <a href="${esc(pub.publisherUrl)}" target="_blank" rel="noopener noreferrer">${esc(pub.publisherName)} ↗</a>${pub.anilistUrl ? ` • <strong>Reference Database:</strong> <a href="${esc(pub.anilistUrl)}" target="_blank" rel="noopener noreferrer">AniList ↗</a>` : ''}</p>
          </div>
          <div class="series-related-links" style="margin-top:12px;">
            <strong>Related ${esc(genres[0])} Series:</strong> ${related.map(r => `<a href="/manga/${encodeURIComponent(r.slug || r.id)}">${esc(r.title)}</a>`).join(' • ')}
          </div>
          <div class="series-faq-ssr" style="margin-top:14px;">
            <h2>Frequently Asked Questions</h2>
            <dl>
              <dt><strong>How many chapters does ${esc(manga.title)} have?</strong></dt>
              <dd>${esc(manga.title)} currently lists ${totalCh > 0 ? totalCh + ' chapters' : 'all indexed chapters'} on Managaa.</dd>
              <dt><strong>Who is the author of ${esc(manga.title)}?</strong></dt>
              <dd>${esc(manga.title)} is written by ${esc(author)}${artist !== author ? ` and illustrated by ${esc(artist)}` : ''}.</dd>
              <dt><strong>What genre is ${esc(manga.title)}?</strong></dt>
              <dd>${esc(manga.title)} is a ${esc(manga.demographic || '')} ${esc(manga.type || 'Manga')} featuring ${esc(genres.join(', '))}.</dd>
            </dl>
          </div>
        </div>
      </div>
    </section>`;

  html = html.replace(/<section id="seriesSection"[\s\S]*?<\/section>/, ssrSeriesHtml);
  return { filePath: path.join(outDir, `${slug}.html`), html };
}

const args = process.argv.slice(2);
if (args.includes('--list-batches')) {
  console.log(`Total manga: ${db.length} | Batches: ${batches.length} (~${batchSize}/batch)`);
  batches.forEach(b => {
    const cats = [...new Set(b.items.map(getCategoryKey))].slice(0, 3).join(', ');
    console.log(`Batch ${String(b.batchNum).padStart(2, '0')} (${b.items.length} titles): ${cats}`);
  });
  process.exit(0);
}

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

let targetBatches = [];
const batchArg = args.find(a => a.startsWith('--batch='));
const fromArg = args.find(a => a.startsWith('--from='));
const toArg = args.find(a => a.startsWith('--to='));

if (args.includes('--all')) {
  targetBatches = batches;
} else if (batchArg) {
  const n = parseInt(batchArg.split('=')[1], 10);
  targetBatches = batches.filter(b => b.batchNum === n);
} else if (fromArg && toArg) {
  const f = parseInt(fromArg.split('=')[1], 10);
  const t = parseInt(toArg.split('=')[1], 10);
  targetBatches = batches.filter(b => b.batchNum >= f && b.batchNum <= t);
}

let generated = 0;
for (const b of targetBatches) {
  for (const m of b.items) {
    const { filePath, html } = buildPageHtml(m);
    fs.writeFileSync(filePath, html, 'utf8');
    generated++;
  }
  console.log(`Batch ${b.batchNum}/${batches.length} generated (${b.items.length} pages).`);
}
console.log(`Total static SEO/GEO/AIO pages generated: ${generated}`);
