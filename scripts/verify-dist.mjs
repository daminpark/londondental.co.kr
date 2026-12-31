import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, 'dist');

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function readDistFile(relativePath) {
  const filePath = join(dist, relativePath);
  assert(existsSync(filePath), `Missing dist file: ${relativePath}`);
  return readFileSync(filePath, 'utf8');
}

function readRoute(routePath) {
  const cleanPath = routePath.replace(/^\/|\/$/g, '');
  const candidates = cleanPath
    ? [join(cleanPath, 'index.html'), `${cleanPath}.html`]
    : ['index.html'];

  const match = candidates.find((candidate) => existsSync(join(dist, candidate)));
  assert(match, `Missing built route: ${routePath}`);
  return readDistFile(match);
}

function assertIncludes(content, snippet, label) {
  assert(content.includes(snippet), `${label} missing "${snippet}"`);
}

const routes = ['/en/', '/ko/', '/en/services/', '/ko/services/', '/en/faq/', '/ko/privacy-policy/'];

for (const route of routes) {
  const html = readRoute(route);
  assertIncludes(html, 'rel="canonical"', `${route} canonical`);
  assertIncludes(html, 'hreflang="en"', `${route} English alternate`);
  assertIncludes(html, 'hreflang="ko"', `${route} Korean alternate`);
  assertIncludes(html, 'application/ld+json', `${route} structured data`);
  assertIncludes(html, '/llms.txt', `${route} LLM discovery`);
  assertIncludes(html, 'ReserveAction', `${route} booking action`);
}

const llms = readDistFile('llms.txt');
const llmsFull = readDistFile('llms-full.txt');
const llmsKo = readDistFile('llms-ko.txt');

assertIncludes(llms, 'London Dental Clinic', 'llms.txt');
assertIncludes(llms, 'Dr. Fiona Park', 'llms.txt');
assertIncludes(llmsFull, 'London Dental Clinic', 'llms-full.txt');
assertIncludes(llmsFull, 'Dr. Fiona Park', 'llms-full.txt');
assertIncludes(llmsKo, '런던치과의원', 'llms-ko.txt');
assertIncludes(llmsKo, '박지연', 'llms-ko.txt');

readDistFile('robots.txt');
readDistFile('_headers');

// Every page in the sitemap must name itself as canonical, and link only to pages that exist.
const site = 'https://www.londondental.co.kr';
const pageUrls = [...readDistFile('sitemap-0.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert(pageUrls.length > 0, 'Sitemap is empty');

function assertPage(path, label) {
  assert(path.endsWith('/'), `${label} links to ${path} without a trailing slash (causes a redirect)`);
  readRoute(path);
}

for (const url of pageUrls) {
  const html = readRoute(url.replace(site, ''));
  assertIncludes(html, `rel="canonical" href="${url}"`, `${url} canonical`);
  for (const [, path] of html.matchAll(/href="(?:https:\/\/www\.londondental\.co\.kr)?(\/(?:en|ko)\b[^"#]*)/g)) {
    assertPage(path, url);
  }
}

const booking = 'https://booking.naver.com/booking/13/bizes/185268';
for (const [name, content] of Object.entries({ 'llms.txt': llms, 'llms-full.txt': llmsFull, 'llms-ko.txt': llmsKo })) {
  assertIncludes(content, booking, name);
  for (const [, path] of content.matchAll(/https:\/\/www\.londondental\.co\.kr(\/(?:en|ko)\b[^\s)]*)/g)) {
    assertPage(path, name);
  }
}

// Without a 404 page, Cloudflare Pages answers every wrong address with the homepage.
assertIncludes(readDistFile('404.html'), 'noindex', '404.html');

console.log(`Verified ${pageUrls.length} pages, LLM files, headers, robots, 404 and sitemap output.`);
