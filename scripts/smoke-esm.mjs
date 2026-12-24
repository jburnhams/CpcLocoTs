import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const esmPath = path.join(__dirname, '..', 'dist', 'bundles', 'cpclocots.esm.js');
const mod = await import(pathToFileURL(esmPath).href);

assert.strictEqual(typeof mod.Engine, 'function', 'ESM build should export Engine class');
assert.strictEqual(typeof mod.Runtime, 'function', 'ESM build should export Runtime class');
assert.strictEqual(typeof mod.BasicSession, 'function', 'ESM build should export BasicSession class');
assert.strictEqual(typeof mod.Debugger, 'function', 'ESM build should export Debugger class');
assert.strictEqual(typeof mod.CpcVm, 'function', 'ESM build should export CpcVm class');

console.log('esm smoke test passed');
