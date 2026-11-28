// Finds Jira tickets ready for API testing via Jira Cloud REST API v3 (GET /rest/api/3/search/jql).
//
// Env (from repository secrets — never printed, never written to files):
//   JIRA_BASE_URL   e.g. https://your-site.atlassian.net
//   JIRA_EMAIL      Atlassian account email
//   JIRA_API_TOKEN  Atlassian API token
// Env (plain):
//   JQL             the query
// Out:
//   count=<n> and keys=<comma-separated> in $GITHUB_OUTPUT
//   Markdown with the count and ticket keys in $GITHUB_STEP_SUMMARY (keys only: no URLs, no secrets)
// Exit code 1 on missing secrets or any HTTP/network error, so the scheduled regression is not started blindly.
const fs = require('fs');

// Trim: a secret pasted with a trailing newline/space breaks Basic auth, and Jira Cloud then
// answers the search anonymously with HTTP 200 and zero issues instead of 401.
const clean = (v) => (v || '').trim();
const JIRA_BASE_URL = clean(process.env.JIRA_BASE_URL);
const JIRA_EMAIL = clean(process.env.JIRA_EMAIL);
const JIRA_API_TOKEN = clean(process.env.JIRA_API_TOKEN);
const JQL = clean(process.env.JQL);
const PAGE_SIZE = 100;
const MAX_PAGES = 50;

const summary = (text) => {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
  console.log(text);
};
const output = (k, v) => {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
};
const fail = (why) => {
  summary(`## Jira: тікети для API-тестування\n\n:x: ${why}\n\nРегресію за розкладом не запущено.`);
  process.exit(1);
};

const missing = Object.entries({ JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN }).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) fail(`Не задано секрети репозиторію: ${missing.join(', ')}.`);
if (!JQL) fail('Не задано JQL.');

let base;
try {
  base = new URL(JIRA_BASE_URL);
} catch {
  fail('JIRA_BASE_URL — не валідна адреса.');
}
if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
  fail('JIRA_BASE_URL має починатися з https://.');
}
const basePath = base.pathname.replace(/\/+$/, '');
const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');

async function jiraGet(url) {
  let res;
  try {
    res = await fetch(url, { headers: { Authorization: auth, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  } catch (e) {
    // e.message can include the host; report only the error class.
    fail(`Jira недоступна (мережева помилка: ${e.name}).`);
  }
  if (!res.ok) {
    let details = '';
    try {
      const body = await res.json();
      details = [...(body.errorMessages || []), ...Object.values(body.errors || {})].join('; ');
    } catch { /* not JSON */ }
    const hint = res.status === 401 ? ' Перевірте JIRA_EMAIL і JIRA_API_TOKEN.' : res.status === 403 ? ' У користувача немає доступу.' : '';
    fail(`Jira відповіла HTTP ${res.status}.${hint}${details ? ' Деталі: ' + details : ''}`);
  }
  return res.json();
}

function searchPage(nextPageToken) {
  const url = new URL(base.origin + basePath + '/rest/api/3/search/jql');
  url.searchParams.set('jql', JQL);
  url.searchParams.set('fields', 'key');
  url.searchParams.set('maxResults', String(PAGE_SIZE));
  if (nextPageToken) url.searchParams.set('nextPageToken', nextPageToken);
  return jiraGet(url);
}

(async () => {
  // Fail loudly on bad credentials: otherwise an anonymous search silently returns 0 issues.
  await jiraGet(new URL(base.origin + basePath + '/rest/api/3/myself'));

  const keys = [];
  let token;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await searchPage(token);
    for (const issue of body.issues || []) keys.push(issue.key);
    token = body.nextPageToken;
    if (body.isLast !== false || !token) break;
  }

  output('count', keys.length);
  output('keys', keys.join(','));

  const lines = ['## Jira: тікети для API-тестування', '', `JQL: \`${JQL}\``, '', `Знайдено тікетів: **${keys.length}**`];
  if (keys.length) lines.push('', ...keys.map((k) => `- ${k}`), '', 'Регресію буде запущено.');
  else lines.push('', 'Тікетів немає — регресію за розкладом пропущено.');
  summary(lines.join('\n'));
})();
