const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const publicDir = path.join(__dirname, 'public');
const binary = path.join(root, 'prover', 'target', 'release', 'chameleon-prover');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const maxOutput = 100000;
let busy = false;

function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
}
function available() { try { fs.accessSync(binary, fs.constants.X_OK); return true; } catch { return false; } }
function argsFor(body) {
  if (body.action === 'status') return ['status'];
  if (body.action === 'benchmark') return ['benchmark'];
  if (body.action === 'simulate') {
    if (!['quantum', 'regulatory', 'both'].includes(body.threat) || !Number.isInteger(body.level) || body.level < 0 || body.level > 100) throw Error('Choose a valid threat and a level from 0 to 100.');
    return ['simulate', '--threat', body.threat, '--level', String(body.level)];
  }
  if (body.action === 'prove') {
    if (!['bn254', 'bls12-381'].includes(body.backend) || ![body.a, body.b].every(v => typeof v === 'string' && /^(0|[1-9]\d*)$/.test(v) && BigInt(v) <= 18446744073709551615n)) throw Error('Choose a backend and whole-number inputs between 0 and 18446744073709551615.');
    if (BigInt(body.a) * BigInt(body.b) > 18446744073709551615n) throw Error('The product must fit in an unsigned 64-bit integer.');
    return ['prove', '--backend', body.backend, '--a', body.a, '--b', body.b, '--output', `output/proofs/dashboard-${randomUUID()}.json`];
  }
  throw Error('Unknown action.');
}
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/api/health') return json(res, 200, { available: available(), busy });
  if (req.method === 'POST' && req.url === '/api/run') {
    // Browser requests must originate from this dashboard, not another site.
    if (!req.headers.origin || req.headers.origin !== `http://${req.headers.host}` && req.headers.origin !== `https://${req.headers.host}`) return json(res, 403, { error: 'Invalid request origin.' });
    if (busy) return json(res, 409, { error: 'Another command is running. Please wait.' });
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 4096) req.destroy(); });
    req.on('end', () => {
      let args;
      try { args = argsFor(JSON.parse(raw)); } catch (err) { return json(res, 400, { error: err.message }); }
      if (!available()) return json(res, 503, { error: 'Prover not built. Run: cd prover && cargo build --release' });
      busy = true;
      const child = spawn(binary, args, { cwd: path.join(root, 'prover'), shell: false });
      let output = '', finished = false;
      const timer = setTimeout(() => child.kill(), 120000);
      const append = chunk => { output = (output + chunk.toString()).slice(-maxOutput); };
      child.stdout.on('data', append); child.stderr.on('data', append);
      function finish(code, error) {
        if (finished) return; finished = true; busy = false; clearTimeout(timer);
        json(res, error ? 500 : 200, { exitCode: code, output, error });
      }
      child.on('error', err => finish(null, err.message));
      child.on('close', (code, signal) => finish(code, signal ? `Process stopped (${signal}).` : undefined));
    });
    return;
  }
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
  const files = { '/': ['index.html', 'text/html; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'], '/app.js': ['app.js', 'application/javascript; charset=utf-8'] };
  const file = files[req.url];
  if (!file) return json(res, 404, { error: 'Not found.' });
  fs.readFile(path.join(publicDir, file[0]), (err, data) => {
    if (err) return json(res, 500, { error: 'Unable to load dashboard.' });
    res.writeHead(200, { 'Content-Type': file[1], 'X-Content-Type-Options': 'nosniff' }); res.end(data);
  });
});
if (require.main === module) server.listen(port, host, () => console.log(`Dashboard: http://${host}:${port}`));
module.exports = { server, argsFor };
