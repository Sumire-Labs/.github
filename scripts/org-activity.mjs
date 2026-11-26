import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DAY = 86_400_000;
const root = fileURLToPath(new URL('../', import.meta.url));
export const xml = (value) => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const dateKey = value => new Date(value).toISOString().slice(0, 10);

export function aggregate(repos, histories, asOf) {
  const end = Date.parse(`${asOf}T00:00:00Z`) + DAY;
  if (!Number.isFinite(end)) throw new Error('Invalid snapshot date');
  const start = end - 365 * DAY;
  const publicRepos = repos.filter(repo => !repo.private && repo.visibility === 'public');
  const days = Object.fromEntries(Array.from({ length: 365 }, (_, i) => [dateKey(start + i * DAY), 0]));
  const seen = new Set();
  const languages = {};
  for (const repo of publicRepos) {
    if (repo.language) languages[repo.language] = (languages[repo.language] ?? 0) + 1;
    for (const commit of histories[repo.name] ?? []) {
      const time = Date.parse(commit.date);
      if (!Number.isFinite(time) || time < start || time >= end || seen.has(commit.sha)) continue;
      seen.add(commit.sha);
      days[dateKey(time)]++;
    }
  }
  return {
    organization: 'Sumire-Labs', asOf, since: dateKey(start),
    repositories: publicRepos.length,
    stars: publicRepos.reduce((sum, repo) => sum + repo.stargazers_count, 0),
    commits: seen.size, days,
    languages: Object.entries(languages).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    scope: 'Public repositories, including forks and archives. Unique commit SHAs on default branches, by UTC committer date; includes upstream history and automation. Languages count repositories by primary language, not bytes.',
  };
}

// Design polish follows unslop by Damir Sokolovsky (@heydamir), CC BY 4.0.
// https://heydamir.design/unslop
const colors = ['#252a36', '#514a73', '#7867a8', '#a18bcf', '#c3adee'];
const ink = { primary: '#eef0f5', secondary: '#a3a9b8', muted: '#9199a8', line: '#292d37' };
const font = 'font-family="Segoe UI,Arial,sans-serif"';
const mono = 'font-family="Consolas,Menlo,monospace"';
const text = (x, y, value, extra = '') => `<text x="${x}" y="${y}" ${extra}>${xml(value)}</text>`;
function svg(height, title, description, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}" viewBox="0 0 1000 ${height}" role="img" aria-labelledby="title desc">
<title id="title">${xml(title)}</title><desc id="desc">${xml(description)}</desc>
<metadata>Design polish with unslop by Damir Sokolovsky (@heydamir), CC BY 4.0; https://heydamir.design/unslop</metadata>
<style>text { font-variant-numeric: tabular-nums; }</style>
<rect x=".5" y=".5" width="999" height="${height - 1}" rx="12" fill="#13161e" stroke="${ink.line}"/>
<g ${font} fill="${ink.primary}">${body}</g></svg>\n`;
}

function calendarBody(data) {
  const first = Date.parse(`${data.since}T00:00:00Z`);
  const offset = new Date(first).getUTCDay();
  const peak = Math.max(1, ...Object.values(data.days));
  const cells = [];
  const months = [];
  let previousMonth = '';
  for (const [i, [date, count]] of Object.entries(Object.entries(data.days))) {
    const position = Number(i) + offset;
    const week = Math.floor(position / 7), day = position % 7;
    const x = 64 + week * 15 + day * 10, y = 214 + day * 8 - week * .9;
    const height = count ? 5 + Math.log1p(count) / Math.log1p(peak) * 88 : 0;
    const level = count ? Math.max(1, Math.ceil(Math.log1p(count) / Math.log1p(peak) * 4)) : 0;
    const points = points => points.map(p => p.join(',')).join(' ');
    cells.push({ depth: y, markup: `<g><title>${date}: ${count} commits</title>` +
      (height ? `<polygon points="${points([[x + 8, y + 6.4 - height], [x + 20, y + 5.68 - height], [x + 20, y + 5.68], [x + 8, y + 6.4]])}" fill="#514575"/><polygon points="${points([[x, y - height], [x + 8, y + 6.4 - height], [x + 8, y + 6.4], [x, y]])}" fill="#353451"/>` : '') +
      `<polygon points="${points([[x, y - height], [x + 12, y - .72 - height], [x + 20, y + 5.68 - height], [x + 8, y + 6.4 - height]])}" fill="${colors[level]}"/></g>` });
    const month = date.slice(0, 7);
    if (month !== previousMonth && (Number(i) === 0 || date.endsWith('-01'))) {
      const label = new Date(`${date}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
      // The first partial week can be too close to the following month's label.
      if (Number(i) > 14 || Number(date.slice(8)) <= 15) months.push(text(105 + week * 15, 298 - week * .9, label, `font-size="14" fill="${ink.muted}" ${mono}`));
      previousMonth = month;
    }
  }
  // Draw rear cells before front cells so taller columns occlude correctly.
  let body = text(32, 40, 'Sumire Labs', 'font-size="24" font-weight="500"');
  body += text(32, 68, 'Public repository activity · last 365 days', `font-size="16" fill="${ink.secondary}"`);
  body += cells.sort((a, b) => a.depth - b.depth).map(cell => cell.markup).join('') + months.join('');
  body += text(48, 216, 'Sun', `font-size="14" text-anchor="end" fill="${ink.muted}" ${mono}`);
  body += text(104, 264, 'Sat', `font-size="14" text-anchor="end" fill="${ink.muted}" ${mono}`);
  body += text(32, 332, 'Daily commits · logarithmic height', `font-size="14" fill="${ink.muted}"`);
  body += text(744, 332, 'Less', `font-size="14" fill="${ink.muted}"`);
  colors.forEach((color, i) => { body += `<rect x="${792 + i * 20}" y="320" width="12" height="12" fill="${color}"/>`; });
  body += text(900, 332, 'More', `font-size="14" fill="${ink.muted}"`);
  return body;
}

export function renderDashboard(data) {
  let body = calendarBody(data);
  body += `<path d="M32 360H968" stroke="${ink.line}"/>`;
  const metrics = [[data.repositories, 'Public repositories'], [data.stars, 'Stars across public repos'], [data.commits, 'Unique commits · 365 days'], [data.mergedPRs, 'Merged PRs · 30 days']];
  metrics.forEach(([value, label], i) => {
    const x = 32 + i * 240;
    body += text(x, 416, value.toLocaleString('en-US'), `font-size="32" font-weight="500" ${mono}`);
    body += text(x, 448, label, `font-size="14" fill="${ink.secondary}"`);
  });
  body += `<path d="M32 480H968" stroke="${ink.line}"/>`;
  body += text(32, 512, 'Primary languages', 'font-size="16" font-weight="500"');
  body += text(528, 512, 'Monthly commits', 'font-size="16" font-weight="500"');
  body += text(32, 536, 'Share of repositories with a detected language', `font-size="14" fill="${ink.muted}"`);
  const palette = ['#a79abf', '#769c98', '#b4a180', '#8191ad', '#a68493', '#626b7d'];
  const groups = data.languages.slice(0, 5);
  if (data.languages.length > 5) groups.push(['Other', data.languages.slice(5).reduce((n, [, count]) => n + count, 0)]);
  const total = groups.reduce((n, [, count]) => n + count, 0);
  const circumference = 2 * Math.PI * 60;
  let consumed = 0;
  body += '<circle cx="112" cy="632" r="60" fill="none" stroke="#252a36" stroke-width="20"/>';
  groups.forEach(([name, count], i) => {
    const arc = total ? count / total * circumference : 0;
    body += `<circle cx="112" cy="632" r="60" fill="none" stroke="${palette[i]}" stroke-width="20" stroke-dasharray="${arc} ${circumference - arc}" stroke-dashoffset="${-consumed}" transform="rotate(-90 112 632)"/>`;
    const y = 568 + i * 28;
    body += `<rect x="208" y="${y - 8}" width="8" height="8" fill="${palette[i]}"/>`;
    body += text(228, y, name, `font-size="14" fill="${ink.secondary}"`);
    body += text(472, y, `${count} · ${total ? Math.round(count / total * 100) : 0}%`, `font-size="14" fill="${ink.muted}" text-anchor="end" ${mono}`);
    consumed += arc;
  });
  body += text(112, 632, total, `font-size="28" font-weight="500" text-anchor="middle" ${mono}`);
  body += text(112, 656, 'repositories', `font-size="14" fill="${ink.secondary}" text-anchor="middle"`);
  const months = new Map();
  for (const [day, count] of Object.entries(data.days)) {
    const key = day.slice(0, 7);
    months.set(key, (months.get(key) ?? 0) + count);
  }
  const maximum = Math.max(1, ...months.values());
  const magnitude = 10 ** Math.floor(Math.log10(maximum / 3));
  const tick = Math.max(1, Math.ceil(maximum / 3 / magnitude) * magnitude);
  const ceiling = tick * 3;
  const step = 384 / Math.max(1, months.size);
  for (let i = 0; i <= 3; i++) {
    const y = 680 - i * 40;
    body += `<path d="M576 ${y}H960" stroke="${ink.line}"/>`;
    body += text(564, y + 4, (i * tick).toLocaleString('en-US'), `font-size="14" text-anchor="end" fill="${ink.muted}" ${mono}`);
  }
  [...months].forEach(([month, count], i) => {
    const x = 576 + i * step + 4;
    const height = count / ceiling * 120;
    const fill = i === months.size - 1 ? '#a79abf' : '#5d6575';
    body += `<g><title>${xml(month)}: ${count} unique commits</title><rect x="${x}" y="${680 - height}" width="${Math.max(1, step - 8)}" height="${height}" rx="2" fill="${fill}"/></g>`;
    if (count > 0 && (count === maximum || i === months.size - 1)) {
      body += text(x + (step - 8) / 2, 672 - height, count.toLocaleString('en-US'), `font-size="14" text-anchor="middle" fill="${ink.secondary}" ${mono}`);
    }
    let label = new Date(`${month}-01T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    if (i === 0 || i === months.size - 1) label += ` '${month.slice(2, 4)}`;
    if (i % 2 === 0 || i === months.size - 1) body += text(x + (step - 8) / 2, 708, label, `font-size="14" fill="${ink.muted}" text-anchor="middle" ${mono}`);
  });
  body += text(528, 536, 'UTC · first and last months may be partial', `font-size="14" fill="${ink.muted}"`);
  body += text(32, 752, 'Includes forks, archived repositories, upstream history and automation', `font-size="14" fill="${ink.muted}"`);
  body += text(32, 780, `Updated ${data.asOf} UTC`, `font-size="14" fill="${ink.muted}" ${mono}`);
  return svg(804, 'Sumire Labs activity, stars, repository statistics and languages', data.scope, body);
}

async function collect(org, asOf, token) {
  const api = async (endpoint, emptyAllowed = false) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const response = await fetch(`https://api.github.com/${endpoint}`, {
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'sumire-labs-profile' },
        signal: AbortSignal.timeout(60_000),
      });
      if (response.status === 409 && emptyAllowed) {
        const body = await response.json();
        if (body.message === 'Git Repository is empty.') return [];
        throw new Error(`GitHub returned 409 for ${endpoint}`);
      }
      if (response.ok) return response.json();
      if ((response.status >= 500 || response.status === 429) && attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, Math.min(30, Number(response.headers.get('retry-after')) || 2 ** attempt) * 1000));
        continue;
      }
      throw new Error(`GitHub ${response.status} for ${endpoint}; existing images were not updated.`);
    }
  };
  const paginate = async (endpoint, emptyAllowed = false) => {
    const result = [];
    for (let page = 1; ; page++) {
      const chunk = await api(`${endpoint}${endpoint.includes('?') ? '&' : '?'}per_page=100&page=${page}`, emptyAllowed);
      if (!Array.isArray(chunk)) throw new Error(`Expected an array from ${endpoint}`);
      result.push(...chunk);
      if (chunk.length < 100) return result;
    }
  };
  const repos = (await paginate(`orgs/${encodeURIComponent(org)}/repos?type=public`))
    .filter(repo => !repo.private && repo.visibility === 'public');
  const end = Date.parse(`${asOf}T00:00:00Z`) + DAY;
  const since = new Date(end - 365 * DAY).toISOString();
  const until = new Date(end - 1).toISOString();
  const histories = {};
  let cursor = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (cursor < repos.length) {
      const repo = repos[cursor++];
      const commits = await paginate(`repos/${encodeURIComponent(org)}/${encodeURIComponent(repo.name)}/commits?since=${since}&until=${until}`, true);
      histories[repo.name] = commits.map(commit => ({ sha: commit.sha, date: commit.commit.committer.date }));
      console.log(`${repo.name}: ${commits.length} commits fetched`);
    }
  }));
  const prSince = dateKey(end - 30 * DAY);
  const query = `org:${org} is:public is:pr is:merged merged:${prSince}..${asOf}`;
  const prs = await api(`search/issues?q=${encodeURIComponent(query)}&per_page=1`);
  if (prs.incomplete_results) throw new Error('GitHub PR search returned incomplete results');
  return { ...aggregate(repos, histories, asOf), organization: org, mergedPRs: prs.total_count, prSince };
}

async function main() {
  const org = process.env.PROFILE_ORG ?? 'Sumire-Labs';
  const asOf = process.env.PROFILE_DATE ?? dateKey(Date.now());
  let data;
  if (process.argv.includes('--render-only')) {
    data = JSON.parse(await readFile(path.join(root, 'profile/assets/activity.json'), 'utf8'));
  } else {
    const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN ?? execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    data = await collect(org, asOf, token);
  }
  const directory = path.join(root, 'profile/assets');
  const outputs = { 'activity.json': JSON.stringify(data, null, 2) + '\n', 'activity.svg': renderDashboard(data) };
  await mkdir(directory, { recursive: true });
  for (const [filename, contents] of Object.entries(outputs)) await writeFile(path.join(directory, filename), contents);
  console.log(`Generated profile for ${data.asOf}: ${data.repositories} repositories, ${data.commits} unique commits.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
