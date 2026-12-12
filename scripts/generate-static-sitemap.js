/**
 * generate-static-sitemap.js
 * ──────────────────────────
 * Generates production-ready sitemap.xml with 1,000+ real manga URLs
 * complying with Google Search Central sitemap specifications (no URI fragments/hashes).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const appJsPath = path.join(__dirname, '..', 'app.js');
const sitemapPath = path.join(__dirname, '..', 'sitemap.xml');

const appJsCode = fs.readFileSync(appJsPath, 'utf8');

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
  navigator: { userAgent: 'NodeTest', serviceWorker: { register: () => Promise.resolve() } },
  location: { hash: '', search: '', pathname: '/', hostname: 'localhost' },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  setInterval: () => {},
  clearInterval: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  console: console
};
domMock.globalThis = domMock;
domMock.window = domMock;

const sandbox = vm.createContext(domMock);
const appScript = new vm.Script(appJsCode + '\n;globalThis.MANGA_DATABASE = MANGA_DATABASE;');
appScript.runInContext(sandbox);

const db = sandbox.MANGA_DATABASE || [];
console.log(`Loaded ${db.length} manga titles from MANGA_DATABASE.`);

const baseUrl = 'https://www.managaa.website';
const today = new Date().toISOString().split('T')[0];

function formatUrlEntry(loc, changefreq, priority) {
  return [
    '  <url>',
    `    <loc>${loc}</loc>`,
    `    <lastmod>${today}</lastmod>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    '  </url>',
  ].join('\n');
}

function writeUrlset(filePath, entries) {
  const content = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
  fs.writeFileSync(filePath, content, 'utf8');
}

const coreEntries = [
  formatUrlEntry(`${baseUrl}/`, 'daily', '1.0'),
  ...['/directory', '/about', '/contact', '/privacy', '/terms', '/dmca'].map((staticPath) =>
    formatUrlEntry(`${baseUrl}${staticPath}`, staticPath === '/directory' ? 'daily' : 'monthly', staticPath === '/directory' ? '0.9' : '0.5')
  ),
];

const seenSlugs = new Set();
const mangaByType = { Manga: [], Manhwa: [], Manhua: [] };
const allMangaEntries = [];

for (const manga of db) {
  const slug = encodeURIComponent(manga.slug || manga.id);
  if (seenSlugs.has(slug)) continue;
  seenSlugs.add(slug);
  const entry = formatUrlEntry(`${baseUrl}/manga/${slug}`, 'weekly', '0.8');
  allMangaEntries.push(entry);
  const bucket = mangaByType[manga.type] ? manga.type : 'Manga';
  mangaByType[bucket].push(entry);
}

// 1. Primary flat sitemap.xml (all URLs)
const allEntries = [...coreEntries, ...allMangaEntries];
writeUrlset(sitemapPath, allEntries);
console.log(`Successfully generated sitemap.xml with ${allEntries.length} URLs at ${sitemapPath}`);

// 2. Segmented sub-sitemaps (<= 100 URLs each) + sitemap-index.xml
const subDir = path.join(__dirname, '..', 'sitemaps');
if (!fs.existsSync(subDir)) fs.mkdirSync(subDir, { recursive: true });

const childSitemaps = [];
const writeChild = (filename, entries) => {
  writeUrlset(path.join(subDir, filename), entries);
  childSitemaps.push({ url: `${baseUrl}/sitemaps/${filename}`, count: entries.length });
};

writeChild('core.xml', coreEntries);
if (mangaByType.Manhwa.length) writeChild('manhwa.xml', mangaByType.Manhwa);
if (mangaByType.Manhua.length) writeChild('manhua.xml', mangaByType.Manhua);

const CHUNK_SIZE = 100;
for (let i = 0; i < mangaByType.Manga.length; i += CHUNK_SIZE) {
  const chunk = mangaByType.Manga.slice(i, i + CHUNK_SIZE);
  const num = String(Math.floor(i / CHUNK_SIZE) + 1).padStart(2, '0');
  writeChild(`manga-${num}.xml`, chunk);
}

const indexPath = path.join(__dirname, '..', 'sitemap-index.xml');
const indexXml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...childSitemaps.map((c) => [
    '  <sitemap>',
    `    <loc>${c.url}</loc>`,
    `    <lastmod>${today}</lastmod>`,
    '  </sitemap>',
  ].join('\n')),
  '</sitemapindex>',
  '',
].join('\n');
fs.writeFileSync(indexPath, indexXml, 'utf8');
console.log(`Generated sitemap-index.xml with ${childSitemaps.length} sub-sitemaps (${allEntries.length} total URLs).`);
