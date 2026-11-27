// Collects the binary files under android/ and ios/ into scripts/native-binaries.b64.json.
// Run after `npm run assets` or a Capacitor upgrade that changes them.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const SKIP = /(^|\/)(build|\.gradle|Pods|public|DerivedData|node_modules)(\/|$)/;
const BIN = /\.(png|jpg|jpeg|webp|jar|keystore)$/i;
const out = {};
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (SKIP.test(p)) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (BIN.test(name) && !name.endsWith('.keystore')) {
      const buf = readFileSync(p);
      out[p] = { sha256: createHash('sha256').update(buf).digest('hex'), b64: buf.toString('base64') };
    }
  }
}
walk('android');
walk('ios');
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(new URL('./native-binaries.b64.json', import.meta.url), JSON.stringify(sorted, null, 1) + '\n');
console.log(`packed ${Object.keys(sorted).length} binary files`);
