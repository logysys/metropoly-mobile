// Restores binary files (gradle-wrapper.jar, app icons, splash images) from
// scripts/native-binaries.b64.json. They are stored as base64 text so the repo can be
// managed through tools that only handle text files. Runs on `npm install`.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';

// Text-only uploads lose the executable bit on the Gradle wrapper script.
if (existsSync('android/gradlew')) chmodSync('android/gradlew', 0o755);

const bundle = new URL('./native-binaries.b64.json', import.meta.url);
if (!existsSync(bundle)) process.exit(0);
const files = JSON.parse(readFileSync(bundle, 'utf8'));
let n = 0;
for (const [path, { sha256, b64 }] of Object.entries(files)) {
  const buf = Buffer.from(b64, 'base64');
  if (createHash('sha256').update(buf).digest('hex') !== sha256) throw new Error(`checksum mismatch for ${path}`);
  if (existsSync(path) && createHash('sha256').update(readFileSync(path)).digest('hex') === sha256) continue;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
  n++;
}
console.log(`restore-binaries: ${n} file(s) written, ${Object.keys(files).length} tracked`);
