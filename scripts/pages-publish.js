// Adds one newman run to the GitHub Pages site directory (a checkout of the gh-pages branch).
//
// Usage: node scripts/pages-publish.js <siteDir> <newman.json> <report.html>
// Env:   RUN_NUMBER (required), RUN_URL, BRANCH (optional, shown in the index)
//
// Result in <siteDir>:
//   runs/<RUN_NUMBER>/index.html  — HTML report of this run
//   latest/index.html             — copy of the newest run's report
//   runs.json                     — manifest of all runs (source of the index)
//   index.html                    — list of runs with date and passed/failed assertions
//   .nojekyll                     — serve files as-is
const fs = require('fs');
const path = require('path');

const [siteDir, newmanJson, reportHtml] = process.argv.slice(2);
const runNumber = Number(process.env.RUN_NUMBER);
if (!siteDir || !newmanJson || !reportHtml || !Number.isInteger(runNumber) || runNumber < 1) {
  console.error('Usage: RUN_NUMBER=<n> node scripts/pages-publish.js <siteDir> <newman.json> <report.html>');
  process.exit(2);
}

const { run } = JSON.parse(fs.readFileSync(newmanJson, 'utf8'));
const a = run.stats.assertions;
const r = run.stats.requests;
const entry = {
  run: runNumber,
  startedAt: new Date(run.timings.started).toISOString(),
  assertions: { total: a.total, passed: a.total - a.failed, failed: a.failed },
  requests: { total: r.total, failed: r.failed },
  ok: a.failed === 0 && r.failed === 0 && run.failures.length === 0,
  runUrl: process.env.RUN_URL || '',
  branch: process.env.BRANCH || '',
};

const copy = (dir) => {
  fs.mkdirSync(path.join(siteDir, dir), { recursive: true });
  fs.copyFileSync(reportHtml, path.join(siteDir, dir, 'index.html'));
};
copy(path.join('runs', String(runNumber)));
copy('latest');

const manifestPath = path.join(siteDir, 'runs.json');
const runs = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : [];
// A re-run of the same workflow run keeps its run_number: replace instead of duplicating.
const next = runs.filter((x) => x.run !== runNumber).concat(entry).sort((x, y) => y.run - x.run);
fs.writeFileSync(manifestPath, JSON.stringify(next, null, 2) + '\n');
fs.writeFileSync(path.join(siteDir, '.nojekyll'), '');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => iso.replace('T', ' ').slice(0, 16) + ' UTC';

const rows = next.map((x) => `
      <tr class="${x.ok ? 'ok' : 'fail'}">
        <td><a href="runs/${x.run}/">#${x.run}</a></td>
        <td>${esc(fmtDate(x.startedAt))}</td>
        <td>${x.ok ? 'пройшов' : 'є падіння'}</td>
        <td class="num">${x.assertions.passed}</td>
        <td class="num">${x.assertions.failed}</td>
        <td class="num">${x.assertions.total}</td>
        <td>${esc(x.branch)}</td>
        <td>${x.runUrl ? `<a href="${esc(x.runUrl)}">лог</a>` : ''}</td>
      </tr>`).join('');

const html = `<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Petstore API regression</title>
  <style>
    :root { color-scheme: light dark; --ok: #1a7f37; --fail: #cf222e; --line: #8884; }
    body { font: 15px/1.5 system-ui, sans-serif; margin: 0 auto; max-width: 960px; padding: 24px 16px; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    p { margin: 0 0 16px; }
    .wrap { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { padding: 6px 10px; border-bottom: 1px solid var(--line); text-align: left; white-space: nowrap; }
    th { font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    tr.ok td:nth-child(3) { color: var(--ok); }
    tr.fail td:nth-child(3), tr.fail td:nth-child(5) { color: var(--fail); font-weight: 600; }
  </style>
</head>
<body>
  <h1>Petstore CRUD — API regression</h1>
  <p>Останній прогін: <a href="latest/">latest</a>. Числа — з JSON-звіту newman кожного прогону.</p>
  <div class="wrap">
    <table>
      <thead>
        <tr><th>Прогін</th><th>Дата</th><th>Результат</th><th class="num">Пройшло</th><th class="num">Впало</th><th class="num">Усього assertions</th><th>Гілка</th><th>GitHub Actions</th></tr>
      </thead>
      <tbody>${rows}
      </tbody>
    </table>
  </div>
</body>
</html>
`;
fs.writeFileSync(path.join(siteDir, 'index.html'), html);
console.log(`Published run #${runNumber}: ${entry.assertions.passed} passed, ${entry.assertions.failed} failed (${next.length} runs in index)`);
