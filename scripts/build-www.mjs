/* Copies the web app into www/ — the clean asset root Capacitor wraps.
   Source files stay at the repo root so GitHub Pages keeps serving them
   directly; www/ is generated and git-ignored.

   `npm run build -- --site` builds the same tree for the web host
   (https://minimalist.stackdplatform.com, architecture §30): it adds the legal
   pages and _headers, which the phone apps do not ship. */
import { rmSync, mkdirSync, cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = process.argv.includes('--site');

const ASSETS = [
  'index.html',
  'app.js',
  'src',
  'styles',
  'fonts',
  'manifest.webmanifest',
  'sw.js',
  'icons',
];
/* web host only */
const SITE_ASSETS = ['privacy.html', 'terms.html', 'account-deletion.html', 'support.html', '_headers', '_redirects'];
const SITE_OPTIONAL = [];

const wanted = SITE ? [...ASSETS, ...SITE_ASSETS, ...SITE_OPTIONAL.filter(existsSync)] : ASSETS;

rmSync('www', { recursive: true, force: true });
mkdirSync('www', { recursive: true });

for (const a of wanted) {
  if (!existsSync(a)) {
    console.error(`build-www: missing asset "${a}"`);
    process.exit(1);
  }
  cpSync(a, `www/${a}`, { recursive: true });
}

/* What only the build knows is written on <html>, where the app reads it.
   data-age-range="on": this iPhone app carries Apple's Declared Age Range
   capability, so src/agesignal.js may ask Apple (docs/prd-age-signals.md
   D-7). The TestFlight workflow passes the variable that adds the
   capability, and compares the two on the signed app. */
if (process.env.IOS_DECLARED_AGE_RANGE === 'true') {
  const page = readFileSync('www/index.html', 'utf8');
  const marked = page.replace(/<html(?=[\s>])/, '<html data-age-range="on"');
  if (marked === page) { console.error('build-www: no <html> tag to mark in index.html'); process.exit(1); }
  writeFileSync('www/index.html', marked);
}

console.log(`build-www: copied ${wanted.length} entries into www/${SITE ? ' (site: legal pages and _headers included)' : ''}`);
