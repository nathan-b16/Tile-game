// Copies the pure game rules the server also needs into supabase/functions/_shared/, so the
// app and the server build exactly the same boards. Deno needs ".ts" on relative imports, so
// those are rewritten. Run after changing src/game.ts, src/daily.ts or src/leagueRules.ts:
//   npm run sync-shared            (copy)
//   npm run sync-shared -- --check (fail if the copies are out of date; used by `npm run check`)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const FILES = ['game.ts', 'palettes.ts', 'daily.ts', 'leagueRules.ts'];
const check = process.argv.includes('--check');
let stale = [];

for (const f of FILES) {
  const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  const out =
    `// GENERATED from src/${f} by scripts/sync-shared.cjs. Don't edit here; edit src/${f}.\n` +
    src.replace(/from '\.\/(\w+)'/g, "from './$1.ts'");
  const dest = path.join(root, 'supabase', 'functions', '_shared', f);
  const current = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : '';
  // Compare without line endings: git on Windows checks files out with CRLF, on Linux with LF.
  const lf = (s) => s.replace(/\r\n/g, '\n');
  if (lf(current) === lf(out)) continue;
  if (check) stale.push(f);
  else {
    fs.writeFileSync(dest, out);
    console.log(`copied src/${f} -> supabase/functions/_shared/${f}`);
  }
}

if (check && stale.length) {
  console.error(`Out of date in supabase/functions/_shared: ${stale.join(', ')}. Run: npm run sync-shared`);
  process.exit(1);
}
