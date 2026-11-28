// Decides whether a scheduled run is the "Monday 08:00 Europe/Kyiv" one.
//
// GitHub Actions cron is UTC-only, and Kyiv is UTC+2 in winter and UTC+3 in summer.
// The workflow therefore has two crons — 06:00 UTC (= 08:00 in winter) and 05:00 UTC
// (= 08:00 in summer). This script keeps only the one that matches Kyiv's current offset.
//
// Env:  SCHEDULE — the cron that fired (github.event.schedule), e.g. "0 5 * * 1"
//       NOW      — optional ISO date, for tests only
// Out:  due=true|false in $GITHUB_OUTPUT; one line of explanation on stdout.
const fs = require('fs');

const TARGET_HOUR = 8;
const TZ = 'Europe/Kyiv';

function kyivOffsetHours(date) {
  // "GMT+2" / "GMT+3" from Intl; avoids depending on the runner's system timezone.
  const part = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' })
    .formatToParts(date)
    .find((p) => p.type === 'timeZoneName').value;
  const m = /^GMT([+-]\d{1,2})(?::(\d{2}))?$/.exec(part);
  if (!m) throw new Error(`Unexpected offset format for ${TZ}: ${part}`);
  return Number(m[1]) + (m[2] ? Math.sign(Number(m[1])) * Number(m[2]) / 60 : 0);
}

const schedule = (process.env.SCHEDULE || '').trim();
const fields = schedule.split(/\s+/);
if (fields.length !== 5 || !/^\d+$/.test(fields[1])) {
  console.error(`Cannot read the UTC hour from SCHEDULE="${schedule}"`);
  process.exit(2);
}
const cronUtcHour = Number(fields[1]);
const now = process.env.NOW ? new Date(process.env.NOW) : new Date();
const offset = kyivOffsetHours(now);
const kyivHour = (cronUtcHour + offset + 24) % 24;
const due = kyivHour === TARGET_HOUR;

const msg = due
  ? `Cron "${schedule}" = ${String(kyivHour).padStart(2, '0')}:00 за Києвом (UTC+${offset}): запуск за розкладом.`
  : `Cron "${schedule}" = ${String(kyivHour).padStart(2, '0')}:00 за Києвом (UTC+${offset}), а не 08:00: цей запуск пропущено (cron для іншого сезону).`;
console.log(msg);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `due=${due}\n`);
