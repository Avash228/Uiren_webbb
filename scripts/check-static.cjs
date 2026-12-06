/* Checks real generated HTML, assets and GitHub Pages entry points. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.resolve(__dirname, '../build');
const expected = { '': 'ru', ru: 'ru', kz: 'kk', en: 'en' };
for (const [route, language] of Object.entries(expected)) {
  const html = fs.readFileSync(path.join(root, route, 'index.html'), 'utf8');
  const doc = new JSDOM(html).window.document;
  assert.equal(doc.documentElement.lang, language, `${route}: lang`);
  assert.equal(doc.querySelectorAll('h1').length, 1, `${route}: one h1`);
  assert.ok(doc.querySelector('main'), `${route}: main`);
  assert.ok(doc.querySelector('nav'), `${route}: nav`);
  assert.ok(doc.querySelector('footer'), `${route}: footer`);
  assert.ok(doc.querySelector('meta[name="description"]').content.length > 50);
  assert.equal(doc.querySelector('link[rel="canonical"]').href, `https://uirenweb.github.io/${route ? route + '/' : ''}`);
  assert.equal(doc.querySelectorAll('link[hreflang]').length, 4);
  assert.ok(JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@context']);
  for (const link of doc.querySelectorAll('a[href^="#"]')) {
    const hash = link.getAttribute('href');
    if (hash.startsWith('#/')) continue;
    assert.ok(doc.getElementById(decodeURIComponent(hash.slice(1))), `${route}: missing target ${hash}`);
  }
  for (const asset of doc.querySelectorAll('script[src],link[rel="stylesheet"]')) {
    const url = asset.getAttribute('src') || asset.getAttribute('href');
    if (url.startsWith('/')) assert.ok(fs.existsSync(path.join(root, url)), `Missing build asset ${url}`);
  }
  for (const link of doc.querySelectorAll('a[target="_blank"]')) assert.ok(link.rel.includes('noopener'), 'External link rel');
  assert.equal(doc.querySelectorAll('img:not([alt])').length, 0);
  console.log(`PASS static HTML /${route ? route + '/' : ''}: content, metadata, links, semantics and assets`);
}
assert.ok(fs.readFileSync(path.join(root, 'robots.txt'), 'utf8').includes('Sitemap: https://uirenweb.github.io/sitemap.xml'));
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
assert.equal((sitemap.match(/<loc>/g) || []).length, 4);
assert.ok(fs.existsSync(path.join(root, '404.html')));
assert.ok(fs.existsSync(path.join(root, 'social-card.png')));
assert.ok(fs.existsSync(path.join(root, '.nojekyll')));
console.log('PASS GitHub Pages: sitemap, robots, 404, social image and .nojekyll');
