const test = require('node:test');
const assert = require('node:assert/strict');
const { server, argsFor } = require('./server');

test('builds safe prover arguments', () => {
  const args = argsFor({ action: 'prove', backend: 'bn254', a: '3', b: '7' });
  assert.deepEqual(args.slice(0, 7), ['prove', '--backend', 'bn254', '--a', '3', '--b', '7']);
  assert.match(args[8], /^output\/proofs\/dashboard-[\da-f-]+\.json$/);
  assert.deepEqual(argsFor({ action: 'simulate', threat: 'quantum', level: 90 }), ['simulate', '--threat', 'quantum', '--level', '90']);
});
test('rejects malformed and out-of-range inputs', () => {
  assert.throws(() => argsFor({ action: 'prove', backend: 'bn254', a: '3; ls', b: '7' }));
  assert.throws(() => argsFor({ action: 'prove', backend: 'bn254', a: '18446744073709551616', b: '7' }));
  assert.throws(() => argsFor({ action: 'prove', backend: 'bn254', a: '18446744073709551615', b: '2' }));
  assert.throws(() => argsFor({ action: 'simulate', threat: 'quantum', level: 101 }));
  assert.throws(() => argsFor({ action: 'unknown' }));
});
test('serves dashboard and rejects cross-origin execution', async t => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const page = await fetch(base); assert.equal(page.status, 200); assert.match(await page.text(), /Cryptography that/);
  const response = await fetch(`${base}/api/run`, { method: 'POST', headers: { origin: 'http://evil.example', 'content-type': 'application/json' }, body: JSON.stringify({ action: 'status' }) });
  assert.equal(response.status, 403);
});
