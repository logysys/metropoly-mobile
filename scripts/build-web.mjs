// Builds the Monopoly Rush web game (logysys/wriest.com) for the app and copies it into www/.
//
//   GAME_DIR=/path/to/wriest.com    use an existing checkout (skips the clone)
//   GAME_REF=<branch|tag|sha>       what to build (default: contents of game.ref)
//   GAME_REPO=<git url>             default private game repo https://github.com/logysys/wriest.com.git (auth required)
//   GAME_REPO_TOKEN=<token>         read token with access to logysys/wriest.com (CI secret; required if the repo is private)
//   API_ORIGIN=https://monopolyrush.com  where the app sends /api calls
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const API_ORIGIN = (process.env.API_ORIGIN || 'https://monopolyrush.com').replace(/\/+$/, '');
const ref = process.env.GAME_REF || readFileSync(join(root, 'game.ref'), 'utf8').trim();
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...extraEnv } });
const extraEnv = { VITE_API_ORIGIN: API_ORIGIN, VITE_PUBLIC_ORIGIN: API_ORIGIN };

let game = process.env.GAME_DIR ? resolve(process.env.GAME_DIR) : join(root, '.game');
if (!process.env.GAME_DIR) {
  const token = process.env.GAME_REPO_TOKEN;
  const base = process.env.GAME_REPO || 'https://github.com/logysys/wriest.com.git';
  const url = token ? base.replace('https://', `https://x-access-token:${token}@`) : base;
  if (!existsSync(join(game, '.git'))) {
    rmSync(game, { recursive: true, force: true });
    run('git', ['clone', '--filter=blob:none', '--no-checkout', url, game], root);
  }
  run('git', ['fetch', '--depth=1', 'origin', ref], game);
  run('git', ['checkout', '--force', 'FETCH_HEAD'], game);
}
console.log(`building game from ${game} (ref ${ref}) with API ${API_ORIGIN}`);
if (!existsSync(join(game, 'node_modules'))) run('npm', ['ci', '--no-audit', '--no-fund'], game);
run('npm', ['run', 'build', '--', '--base=/'], game);

const dist = join(game, 'dist');
const www = join(root, 'www');
rmSync(www, { recursive: true, force: true });
cpSync(dist, www, { recursive: true });

// Static pages (leaderboard etc.) call the API with relative URLs; point them at monopolyrush.com.
// Also inject the native shell script into every HTML page.
let patched = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.html')) {
      let html = readFileSync(p, 'utf8');
      const before = html;
      html = html.replace(/fetch\((['"])\/api\//g, `fetch($1${API_ORIGIN}/api/`);
      // Drop "Android app" / "Get the app" links: the user is already in the app.
      html = html.replace(/\s*<a [^>]*href="\/download\/"[^>]*>[^<]*<\/a>/g, '');
      if (!html.includes('/app-shell.js')) html = html.replace('</head>', '  <script src="/app-shell.js" defer></script>\n</head>');
      if (html !== before) {
        writeFileSync(p, html);
        patched++;
      }
    }
  }
};
walk(www);
// Not needed inside the app (the /download/ page offers this very app).
for (const f of ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt', 'download']) rmSync(join(www, f), { recursive: true, force: true });
// The game's index.html carries a crawlable landing section (#seo-home) for search engines;
// the app never needs it, so hide it from the first paint.
const indexPath = join(www, 'index.html');
let index = readFileSync(indexPath, 'utf8');
if (!index.includes('app-shell.js')) throw new Error('index.html was not patched');
if (!index.includes('data-app-shell-css')) {
  index = index.replace('</head>', '  <style data-app-shell-css>#seo-home{display:none!important}</style>\n</head>');
  writeFileSync(indexPath, index);
}
console.log(`www/ ready (${patched} HTML files patched)`);
