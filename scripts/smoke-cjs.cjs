const path = require('node:path');
const assert = require('node:assert');

const cjsPath = path.join(__dirname, '..', 'dist', 'cjs', 'index.cjs');
const mod = require(cjsPath);

assert.strictEqual(typeof mod.Engine, 'function', 'CJS build should export Engine class');
assert.strictEqual(typeof mod.Runtime, 'function', 'CJS build should export Runtime class');
assert.strictEqual(typeof mod.BasicSession, 'function', 'CJS build should export BasicSession class');
assert.strictEqual(typeof mod.Debugger, 'function', 'CJS build should export Debugger class');
assert.strictEqual(typeof mod.CpcVm, 'function', 'CJS build should export CpcVm class');

console.log('cjs smoke test passed');
