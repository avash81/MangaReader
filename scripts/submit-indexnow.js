#!/usr/bin/env node
/**
 * submit-indexnow.js — Ping Bing + Yandex IndexNow with all Managaa URLs
 * Usage: node scripts/submit-indexnow.js
 * 
 * IndexNow lets search engines (Bing, Yandex, Seznam, Naver) instantly
 * discover new/updated pages. One ping covers all participating engines.
 */

const https = require('https');

const BASE_URL = 'https://www.managaa.website';
const KEY = 'a3eb2e9182608f942ad7c40e4624c75a';
const KEY_LOCATION = `${BASE_URL}/${KEY}.txt`;

// Static pages
const STATIC_URLS = [
  `${BASE_URL}/`,
  `${BASE_URL}/directory`,
  `${BASE_URL}/about`,
  `${BASE_URL}/contact`,
  `${BASE_URL}/privacy`,
  `${BASE_URL}/terms`,
  `${BASE_URL}/dmca`,
];

// All 1061 manga slugs — dynamically read from the manga/ directory
const path = require('path');
const fs = require('fs');
const mangaDir = path.join(__dirname, '..', 'manga');

const mangaUrls = fs.readdirSync(mangaDir)
  .filter(f => f.endsWith('.html'))
  .map(f => `${BASE_URL}/manga/${f.replace('.html', '')}`);

const ALL_URLS = [...STATIC_URLS, ...mangaUrls];

console.log(`Submitting ${ALL_URLS.length} URLs to IndexNow…`);

const payload = JSON.stringify({
  host: 'www.managaa.website',
  key: KEY,
  keyLocation: KEY_LOCATION,
  urlList: ALL_URLS,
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
    } else if (res.statusCode === 202) {
      console.log('\n✅ Accepted (202).');
    } else {
      console.error(`\n❌ Unexpected status ${res.statusCode}. Check key location: ${KEY_LOCATION}`);
    }
  });
});

req.on('error', (e) => {
  console.error('Request error:', e.message);
});

req.write(payload);
req.end();
