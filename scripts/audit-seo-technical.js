const https = require('https');
const http = require('http');
const fs = require('fs');

function probe(url, headers = {}) {
  return new Promise(resolve => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', ...headers } }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({
        url,
        status: res.statusCode,
        headers: res.headers,
        bodyLen: data.length,
        bodySample: data.slice(0, 300)
      }));
    });
    req.on('error', e => resolve({ url, error: e.message }));
  });
}

async function runAudit() {
  console.log('╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║       ⚡ MANGAVERSE TECHNICAL INFRASTRUCTURE & SEO AUDIT ⚡           ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝\n');

  const tests = [
    'https://www.managaa.website/sitemap.xml',
    'https://www.managaa.website/robots.txt',
    'https://www.managaa.website/',
    'https://managaa.website/sitemap.xml',
    'http://www.managaa.website/sitemap.xml',
    'https://www.managaa.website/manga/the-cataclysmic-necromancer',
    'https://www.managaa.website/manga/the-cataclysmic-necromancer/chapter-1'
  ];

  for (const t of tests) {
    const res = await probe(t);
    console.log(`[Status ${res.status || 'ERR'}] ${res.url}`);
    if (res.headers) {
      if (res.headers.location) console.log(`   Location: ${res.headers.location}`);
      if (res.headers['content-type']) console.log(`   Content-Type: ${res.headers['content-type']}`);
      if (res.headers['x-robots-tag']) console.log(`   X-Robots-Tag: ${res.headers['x-robots-tag']}`);
      if (res.headers['cache-control']) console.log(`   Cache-Control: ${res.headers['cache-control']}`);
      if (res.headers['server']) console.log(`   Server: ${res.headers['server']}`);
    }
    console.log('');
  }

  // Check sitemap XML structure against Google Search Central specifications
  console.log('--- Checking local sitemap.xml against Google Search Central Specs ---');
  const sitemap = fs.readFileSync('sitemap.xml', 'utf8');
  
  // 1. Check size limit
  const byteSize = Buffer.byteLength(sitemap, 'utf8');
  console.log(`File size: ${(byteSize / 1024).toFixed(1)} KB (Google limit: 51,200 KB) -> ${byteSize < 52428800 ? 'PASS ✅' : 'FAIL ❌'}`);

  // 2. Check XML declaration
  const hasXmlDecl = sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>');
  console.log(`XML declaration: ${hasXmlDecl ? 'PASS ✅' : 'FAIL ❌'}`);

  // 3. Check urlset namespace
  const hasUrlset = sitemap.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  console.log(`Namespace schema (sitemaps.org/0.9): ${hasUrlset ? 'PASS ✅' : 'FAIL ❌'}`);

  // 4. URL count
  const urls = sitemap.match(/<loc>(.*?)<\/loc>/g) || [];
  console.log(`Total URLs: ${urls.length} (Google limit: 50,000) -> ${urls.length <= 50000 ? 'PASS ✅' : 'FAIL ❌'}`);

  // 5. Date format check (W3C Datetime YYYY-MM-DD)
  const lastmods = sitemap.match(/<lastmod>(.*?)<\/lastmod>/g) || [];
  const invalidDates = lastmods.filter(m => !/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(m));
  console.log(`W3C Date format check: ${invalidDates.length === 0 ? 'PASS ✅' : 'FAIL ❌ (' + invalidDates.length + ' invalid)'}`);

  // 6. Check for disallowed fragments (#) or invalid schemes
  const invalidUrls = urls.filter(u => u.includes('#') || !u.startsWith('<loc>https://www.managaa.website/'));
  console.log(`URL format (no fragments, exact canonical domain): ${invalidUrls.length === 0 ? 'PASS ✅' : 'FAIL ❌ (' + invalidUrls.length + ' invalid)'}`);

  // 7. Check robots.txt
  console.log('\n--- Checking robots.txt ---');
  const robots = fs.readFileSync('robots.txt', 'utf8');
  console.log(robots.trim());
  const robotsHasSitemap = robots.includes('Sitemap: https://www.managaa.website/sitemap.xml');
  console.log(`robots.txt includes absolute Sitemap directive: ${robotsHasSitemap ? 'PASS ✅' : 'FAIL ❌'}`);

  // 8. Check index.html meta tags
  console.log('\n--- Checking index.html SEO Meta Tags ---');
  const html = fs.readFileSync('index.html', 'utf8');
  const hasCanonical = html.includes('<link rel="canonical"');
  const hasNoindex = html.includes('noindex');
  console.log(`Canonical tag in index.html: ${hasCanonical ? 'PASS ✅' : 'FAIL ❌'}`);
  console.log(`No accidental noindex meta: ${!hasNoindex ? 'PASS ✅' : 'FAIL ❌'}`);
}

runAudit();
