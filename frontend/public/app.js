const $ = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('button')];
let running = false;
async function health() {
  try {
    const data = await (await fetch('/api/health')).json();
    $('connection').textContent = data.available ? 'Connected' : 'Not built';
    $('connection-detail').textContent = data.available ? 'Local prover is ready to run' : 'Build the Rust prover to get started';
    $('connection-foot').innerHTML = data.available ? '<span class="dot"></span> Local environment' : '<span class="dot warning"></span> Setup required';
  } catch { $('connection').textContent = 'Offline'; $('connection-detail').textContent = 'Dashboard server is unavailable'; }
}
async function run(payload, label) {
  if (running) return;
  running = true; buttons.forEach(b => b.disabled = true);
  $('output-state').textContent = 'RUNNING';
  $('output').textContent = `$ ${label}\n\nRunning locally…`;
  $('activity').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const res = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    $('output').textContent = `$ ${label}\n\n${data.output || ''}${data.error ? `\n${data.error}` : ''}`;
    $('output-state').textContent = res.ok && data.exitCode === 0 ? 'COMPLETE' : 'ERROR';
  } catch (error) { $('output').textContent = `Unable to reach the dashboard server: ${error.message}`; $('output-state').textContent = 'ERROR'; }
  finally { running = false; buttons.forEach(b => b.disabled = false); health(); }
}
$('proof-form').addEventListener('submit', e => { e.preventDefault(); run({ action: 'prove', backend: $('backend').value, a: $('input-a').value, b: $('input-b').value }, 'Generate & verify proof'); });
$('sim-form').addEventListener('submit', e => { e.preventDefault(); run({ action: 'simulate', threat: $('threat').value, level: Number($('level').value) }, 'Simulate threat'); });
$('level').addEventListener('input', e => $('level-value').textContent = e.target.value);
$('benchmark').addEventListener('click', () => run({ action: 'benchmark' }, 'Compare backends'));
health();
