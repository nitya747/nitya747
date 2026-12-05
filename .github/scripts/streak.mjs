// Generates .github/assets/streak-stats.svg: total, longest streak (hero), and current/last streak.
import fs from 'node:fs';
const USER = process.env.GH_USER || 'nitya747';
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) throw new Error('GH_TOKEN missing');
const gql = async (query) => {
  const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'streak-card' }, body: JSON.stringify({ query }) });
  const j = await r.json(); if (j.errors) throw new Error(JSON.stringify(j.errors)); return j.data;
};
const created = (await gql(`{user(login:"${USER}"){createdAt}}`)).user.createdAt;
const startYear = new Date(created).getUTCFullYear(), endYear = new Date().getUTCFullYear();
let days = [];
for (let y = startYear; y <= endYear; y++) {
  const d = await gql(`{user(login:"${USER}"){contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${y}-12-31T23:59:59Z"){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`);
  days.push(...d.user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays));
}
const seen = new Set(); days = days.filter(x => !seen.has(x.date) && seen.add(x.date)).sort((a, b) => a.date.localeCompare(b.date));
const total = days.reduce((s, x) => s + x.contributionCount, 0);
let best = { n: 0 }, cur = null, runs = [];
for (const x of days) {
  if (x.contributionCount > 0) { if (!cur) cur = { start: x.date, n: 0 }; cur.n++; cur.end = x.date; }
  else if (cur) { runs.push(cur); cur = null; }
}
if (cur) runs.push(cur);
for (const r of runs) if (r.n > best.n) best = r;
const todayStr = new Date().toISOString().slice(0, 10);
const yest = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
const last = runs[runs.length - 1];
const active = last && (last.end === todayStr || last.end === yest);
const fmt = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const range = (r) => `${fmt(r.start)} - ${fmt(r.end)}`;
const third = active
  ? { label: 'Current Streak', num: last.n, sub: range(last) }
  : { label: 'Previous Streak', num: last ? last.n : 0, sub: last ? range(last) : '' };
const col = (cx, num, label, sub, numFill, size = 40) => `
  <text x="${cx}" y="88" text-anchor="middle" font-size="${size}" font-weight="800" fill="${numFill}">${num}</text>
  <text x="${cx}" y="116" text-anchor="middle" font-size="13" font-weight="700" fill="#a855f7" letter-spacing="1">${label}</text>
  <text x="${cx}" y="138" text-anchor="middle" font-size="11" fill="#f4dcff" opacity="0.7">${sub}</text>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" font-family="'Segoe UI', Ubuntu, sans-serif">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ec4899"/><stop offset="1" stop-color="#a855f7"/></linearGradient></defs>
  <rect x="0.5" y="0.5" width="494" height="194" rx="12" fill="#0d0b12" stroke="#2a1c3c"/>
  <text x="247.5" y="30" text-anchor="middle" font-size="11" font-weight="700" fill="#d8b4fe" opacity="0.5" letter-spacing="3">GITHUB STREAK</text>
  <line x1="165" y1="52" x2="165" y2="150" stroke="#2a1c3c"/><line x1="330" y1="52" x2="330" y2="150" stroke="#2a1c3c"/>
  ${col(82.5, total, 'Contributions', 'all time', '#ffffff', 34)}
  ${col(247.5, best.n, 'LONGEST STREAK', best.n ? range(best) : '', 'url(#g)', 52)}
  ${col(412.5, third.num, third.label, third.sub, '#ffffff', 34)}
  <text x="247.5" y="178" text-anchor="middle" font-size="10" fill="#f4dcff" opacity="0.4">updated ${fmt(todayStr)}</text>
</svg>`;
fs.mkdirSync('.github/assets', { recursive: true });
fs.writeFileSync('.github/assets/streak-stats.svg', svg);
console.log({ total, best, third, active });

// Cache-bust the image URL in the README so GitHub's image proxy fetches the fresh card.
const stamp = `${todayStr}-${total}-${best.n}-${third.num}`.replace(/-/g, '');
for (const f of ['README.md', 'README.source.md']) {
  if (!fs.existsSync(f)) continue;
  const t = fs.readFileSync(f, 'utf8');
  const n = t.replace(/streak-stats\.svg(\?v=[\w]+)?"/g, `streak-stats.svg?v=${stamp}"`);
  if (n !== t) fs.writeFileSync(f, n);
}
