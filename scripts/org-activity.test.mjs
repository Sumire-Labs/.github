import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, renderDashboard, xml } from './org-activity.mjs';

test('only public data is counted, shared commits are deduplicated and UTC boundaries are enforced', () => {
  const repos = [
    { name: 'original', visibility: 'public', private: false, language: 'Java', stargazers_count: 3 },
    { name: 'fork', visibility: 'public', private: false, language: 'Java', stargazers_count: 2 },
    { name: 'private', visibility: 'private', private: true, language: 'Secret', stargazers_count: 99 },
  ];
  const shared = { sha: 'shared', date: '2026-11-26T23:59:59Z' };
  const data = aggregate(repos, {
    original: [shared, { sha: 'first', date: '2025-11-27T00:00:00Z' }, { sha: 'old', date: '2025-11-26T23:59:59Z' }],
    fork: [shared, { sha: 'future', date: '2026-11-27T00:00:00Z' }],
    private: [{ sha: 'secret', date: '2026-11-26T12:00:00Z' }],
  }, '2026-11-26');
  assert.equal(data.repositories, 2);
  assert.equal(data.stars, 5);
  assert.equal(data.commits, 2);
  assert.equal(Object.keys(data.days).length, 365);
  assert.equal(data.days['2025-11-27'], 1);
  assert.equal(data.days['2026-11-26'], 1);
  assert.deepEqual(data.languages, [['Java', 2]]);
});

test('empty data still produces finite SVG geometry and valid escaped labels', () => {
  const data = { ...aggregate([], {}, '2026-11-26'), mergedPRs: 0 };
  const output = renderDashboard(data);
  assert.ok(output.startsWith('<svg'));
  assert.ok(!/NaN|Infinity|undefined/.test(output));
  assert.equal(xml('A&B<"'), 'A&amp;B&lt;&quot;');
});

test('one standalone SVG contains stars, the calendar and both lower charts', () => {
  const data = { ...aggregate([], {}, '2026-11-26'), stars: 58, mergedPRs: 3, languages: [['Java', 22], ['TypeScript', 4]] };
  const output = renderDashboard(data);
  assert.equal((output.match(/<svg\b/g) ?? []).length, 1);
  assert.ok(output.includes('Stars across public repos'));
  assert.ok(output.includes('Monthly commits'));
  assert.ok(output.includes('Primary languages'));
  assert.ok(output.includes('Java'));
  assert.ok(!/<image\b|<script\b|foreignObject/.test(output));
});
