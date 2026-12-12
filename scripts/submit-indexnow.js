#!/usr/bin/env node
/**
 * submit-indexnow.js — Ping Bing + Yandex IndexNow with Managaa URLs
 * Usage:
 *   node scripts/submit-indexnow.js                            (all URLs)
 *   node scripts/submit-indexnow.js --changed-from=sync-log.json (changed URLs only)
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'https://www.managaa.website';
const KEY = 'a3eb2e9182608f942ad7c40e4624c75a';
const KEY_LOCATION = `${BASE_URL}/${KEY}.txt`;

const STATIC_URLS = [
  `${BASE_URL}/`,
  `${BASE_URL}/directory`,
  `${BASE_URL}/about`,
  `${BASE_URL}/contact`,
  `${BASE_URL}/privacy`,
  `${BASE_URL}/terms`,
  `${BASE_URL}/dmca`,
];

const changedArg = process.argv.find((a) => a.startsWith('--changed-from='));
let urlList = [];

if (changedArg) {
  const logFile = path.resolve(__dirname, '..', changedArg.split('=')[1]);
  if (fs.existsSync(logFile)) {
    const log = JSON.parse(fs.readFileSync(logFile, 'utf8'));
    const slugs = Array.isArray(log.changedSlugs) ? log.changedSlugs : [];
    if (slugs.length === 0) {
      console.log('No changed slugs reported in sync-log.json; skipping IndexNow ping.');
      process.exit(0);
    }
    urlList = [`${BASE_URL}/`, `${BASE_URL}/directory`, ...slugs.map((s) => `${BASE_URL}/manga/${encodeURIComponent(s)}`)];
  } else {
    console.log(`Log file not found (${logFile}); skipping changed-only IndexNow ping.`);
    process.exit(0);
  }
} else {
  const mangaDir = path.join(__dirname, '..', 'manga');
  const mangaUrls = fs.readdirSync(mangaDir)
    .filter((f) => f.endsWith('.html'))
    .map((f) => `${BASE_URL}/manga/${f.replace('.html', '')}`);
  urlList = [...STATIC_URLS, ...mangaUrls];
}

console.log(`Submitting ${urlList.length} URLs to IndexNow…`);

const payload = JSON.stringify({
  host: 'www.managaa.website',
  key: KEY,
  keyLocation: KEY_LOCATION,
  urlList,
});

const options = {
  hostname: 'api.indexnow.org',
  port: 443,
  path: '/indexnow',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  },
};

const req = https.request(options, (res) => {
  console.log(`IndexNow response: ${res.statusCode} ${res.statusMessage}`);
  res.on('data', (d) => {
    if (d.toString().trim()) process.stdout.write(d);
  });
  res.on('end', () => {
    if (res.statusCode === 200 || res.statusCode === 202) {
      console.log('\n✅ IndexNow submission accepted — Bing/Yandex will crawl shortly.');
    } else {
      console.error(`\n❌ Unexpected status ${res.statusCode}. Check key location: ${KEY_LOCATION}`);
    }
  });
});

req.on('error', (e) => {
  console.warn('IndexNow request skipped or unreachable:', e.message);
});

req.write(payload);
req.end();
