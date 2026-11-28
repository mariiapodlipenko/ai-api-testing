// Builds a Markdown job summary from newman's JSON report (run.stats / run.failures).
// Usage: node scripts/newman-summary.js reports/newman.json
// Exits 1 when the report is missing or any assertion/request failed, so failures are never hidden.
const fs = require('fs');

const file = process.argv[2] || 'reports/newman.json';
if (!fs.existsSync(file)) {
  console.log('## Petstore CRUD — API regression\n\n:x: Звіт newman не створено (`' + file + '`): прогін не відбувся або впав до завершення.');
  process.exit(1);
}

const { run } = JSON.parse(fs.readFileSync(file, 'utf8'));
const a = run.stats.assertions;
const r = run.stats.requests;
const passed = a.total - a.failed;
const ok = a.failed === 0 && r.failed === 0 && run.failures.length === 0;

const out = [
  '## Petstore CRUD — API regression',
  '',
  ok ? ':white_check_mark: Усі перевірки пройшли' : ':x: Є падіння',
  '',
  '| | Усього | Пройшло | Впало |',
  '|---|---:|---:|---:|',
  `| Assertions | ${a.total} | ${passed} | ${a.failed} |`,
  `| Requests | ${r.total} | ${r.total - r.failed} | ${r.failed} |`,
];

if (run.failures.length) {
  out.push('', '### Падіння', '', '| Запит | Перевірка | Помилка |', '|---|---|---|');
  for (const f of run.failures) {
    const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    out.push(`| ${esc(f.source && f.source.name)} | ${esc(f.error.test || f.error.name)} | ${esc(f.error.message)} |`);
  }
}

console.log(out.join('\n'));
process.exit(ok ? 0 : 1);
