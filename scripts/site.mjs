import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'site');
const output = join(root, 'dist');
const mode = process.argv[2] || 'check';
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.mp4': 'video/mp4',
};

async function filesIn(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  const children = await Promise.all(entries.map((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? filesIn(path) : path;
  }));
  return children.flat();
}

async function check(directory, basePath) {
  const files = await filesIn(directory);
  const pages = new Map();
  const uniqueTitles = new Set();
  const uniqueDescriptions = new Set();
  const normalize = (path) => path.split(sep).join('/');
  for (const file of files.filter((path) => path.endsWith('.html'))) {
    const html = await readFile(file, 'utf8');
    const page = normalize(relative(directory, file));
    const title = html.match(/<title>([^<]+)<\/title>/i)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)"/i)?.[1];
    assert(title && !uniqueTitles.has(title), page + ': missing or duplicate title');
    assert(description && !uniqueDescriptions.has(description), page + ': missing or duplicate description');
    assert(/<html lang="ru">/.test(html), page + ': missing language');
    assert.equal((html.match(/<h1(?:\s|>)/gi) || []).length, 1, page + ': expected one h1');
    assert.equal((html.match(/<main(?:\s|>)/gi) || []).length, 1, page + ': expected one main landmark');
    for (const image of html.matchAll(/<img\b[^>]+>/gi)) {
      assert(/\balt="[^"]*"/.test(image[0]), page + ': image needs alt text');
    }
    const ids = [...html.matchAll(/\sid="([^"]+)"/gi)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, page + ': duplicate HTML id');
    for (const schema of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
      assert.equal(JSON.parse(schema[1])['@context'], 'https://schema.org');
    }
    uniqueTitles.add(title);
    uniqueDescriptions.add(description);
    pages.set(page, { html, ids });
  }
  assert.equal(pages.size, 4);
  const faq = pages.get('index.html').html.match(/<section\b[^>]*\bid="faq"[^>]*>[\s\S]*?<\/section>/)?.[0];
  assert.equal((faq?.match(/<summary>/g) || []).length, 5, 'Expected five FAQ entries');
  assert(pages.get('index.html').html.includes('property="og:image"'));
  for (const file of files.filter((path) => /\.(?:css|html|js)$/.test(path))) {
    const relativePath = normalize(relative(directory, file));
    const content = await readFile(file, 'utf8');
    const refs = extname(file) === '.css'
      ? [...content.matchAll(/url\(["']?([^)"']+)["']?\)/g)]
      : [...content.matchAll(/\b(?:href|src)="([^"]+)"/g)];
    for (const match of refs) {
      const url = new URL(match[1], 'https://demo.invalid' + basePath + relativePath);
      if (url.hostname !== 'demo.invalid' || url.protocol !== 'https:' ||
          /^https:/i.test(match[1]) && relativePath === 'index.html' && !url.pathname.startsWith(basePath)) continue;
      assert(url.pathname.startsWith(basePath), relativePath + ': link leaves deployment base');
      const path = decodeURIComponent(url.pathname.slice(basePath.length)) || 'index.html';
      assert((await stat(join(directory, path))).isFile(), relativePath + ': missing ' + path);
      if (url.hash) assert(pages.get(path)?.ids.includes(decodeURIComponent(url.hash.slice(1))), relativePath + ': missing ' + url.hash + ' in ' + path);
    }
    if (extname(file) === '.js') {
      assert.equal(spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' }).status, 0);
    }
  }
  for (const image of files.filter((path) => /\.(?:webp|jpg)$/.test(path))) {
    assert((await stat(image)).size < 275_000, basename(image) + ': image exceeds page budget');
  }
  console.log('Checked pages, metadata, assets, internal links, and JavaScript.');
}

async function build() {
  const supplied = process.env.PDR_SITE_URL || 'http://127.0.0.1:4173/';
  const site = new URL(supplied);
  assert(['https:', 'http:'].includes(site.protocol) && !site.search && !site.hash && !site.username && !site.password);
  if (!site.pathname.endsWith('/')) site.pathname += '/';
  await mkdir(output, { recursive: true });
  await cp(source, output, { recursive: true, force: true });
  const indexFile = join(output, 'index.html');
  const errorFile = join(output, '404.html');
  const tracking = process.env.PDR_GA4_ID || '';
  assert(!tracking || /^G-[A-Z0-9]{7,16}$/.test(tracking), 'Invalid GA4 measurement ID');
  const demo = process.env.PDR_RELEASE !== '1';
  const realRobots = '<meta name="robots" content="index, follow">';
  const demoRobots = '<meta name="robots" content="noindex, nofollow">';
  const index = (await readFile(indexFile, 'utf8'))
    .replace('content="assets/social.jpg"', 'content="' + new URL('assets/social.jpg', site) + '"')
    .replace('</head>', '  <meta property="og:url" content="' + site + '">\n  <link rel="canonical" href="' + site + '">\n</head>')
    .replace(demoRobots, demo ? demoRobots : realRobots);
  await writeFile(indexFile, index);
  if (!demo) {
    const galleryFile = join(output, 'works.html');
    await writeFile(galleryFile, (await readFile(galleryFile, 'utf8')).replace(demoRobots, realRobots));
  }
  if (tracking && !demo) {
    const hook = "import('./analytics.js').then(({ startAnalytics }) => startAnalytics('" + tracking + "'));\n";
    await appendFile(join(output, 'app.js'), '\n' + hook);
  }
  await writeFile(errorFile, (await readFile(errorFile, 'utf8')).replaceAll('href="/"', 'href="' + site.pathname + '"'));
  const cachedAssets = [
    'style.css', 'app.js', 'assets/intro.mp4', 'assets/hero.webp', 'assets/mark.svg',
    'assets/repair-before.webp', 'assets/repair-during.webp', 'assets/repair-after.webp', 'assets/door-ding.webp', 'assets/silver-coupe.webp', 'assets/arrival.webp',
    'assets/polish-after.webp', 'assets/intro.webp',
    ...['machine','pad','cloth','finish'].flatMap(name=>['assets/'+name+'.mp4','assets/'+name+'.webp']),
  ];
  assert((await stat(join(output, 'assets', 'intro.mp4'))).size < 2_900_000, 'Intro video exceeds page budget');
  const assetVersions = new Map(await Promise.all(cachedAssets.map(async (asset) => {
    const bytes = await readFile(join(output, asset));
    const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 10);
    return [asset, asset + '?v=' + digest];
  })));
  for (const page of (await filesIn(output)).filter((path) => path.endsWith('.html'))) {
    const html = await readFile(page, 'utf8');
    await writeFile(page, html.replace(/\b(href|src|poster|data-film-src|data-before|data-after)="([^"]+)"/g, (original, attribute, url) => {
      return assetVersions.has(url) ? attribute + '="' + assetVersions.get(url) + '"' : original;
    }));
  }
  await writeFile(join(output, '.nojekyll'), '');
  await check(output, site.pathname);
}

function preview(directory, port) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      let target = resolve(directory, '.' + pathname);
      if (target === directory || pathname.endsWith('/')) target = join(target, 'index.html');
      if (!target.startsWith(directory + sep)) {
        response.writeHead(400).end();
        return;
      }
      const bytes = await readFile(target);
      response.writeHead(200, { 'Content-Type': mime[extname(target)] || 'application/octet-stream' });
      response.end(bytes);
    } catch (error) {
      const missing = ['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code);
      if (missing) {
        response.writeHead(404, { 'Content-Type': mime['.html'] });
        response.end(await readFile(join(directory, '404.html')));
      } else {
        response.writeHead(500).end();
      }
    }
  });
  server.listen(port, '127.0.0.1', () => console.log('Local http://127.0.0.1:' + port + '/'));
  return server;
}

if (mode === 'build') {
  await build();
} else if (mode === 'serve') {
  preview(source, Number(process.argv[3] || 4173));
} else if (mode === 'check') {
  await check(source, '/');
  const server = preview(source, 0);
  try {
    await new Promise((done, reject) => {
      server.once('listening', done);
      server.once('error', reject);
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    for (const [path, status] of [['/', 200], ['/works.html', 200], ['/thanks.html', 200], ['/wrong/deep/path', 404]]) {
      const result = await fetch(origin + path);
      assert.equal(result.status, status);
      const html = await result.text();
      if (status === 404) assert(html.includes('Страница не найдена.'));
    }
    console.log('HTTP routes and real 404 passed.');
  } finally {
    server.close();
  }
} else {
  throw new Error('Use check, build, or serve.');
}
