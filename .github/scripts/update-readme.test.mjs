import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseContributionsHtml,
  calculateContributionMetrics,
  aggregateLanguages,
  parseGraphQLUserSummary,
  createGitHubClient,
} from './github-api.mjs';
import { formatActivityLines, groupAndSortEvents } from './activity.mjs';
import {
  renderBannerCard,
  renderStatsCard,
  renderLanguagesCard,
  renderContributionsCard,
  escapeXml,
} from './svg-cards.mjs';
import { replaceMarkedSection } from './update-readme.mjs';

test('groupAndSortEvents sorts out-of-order events descending and collapses duplicate pushes', () => {
  const events = [
    {
      type: 'PushEvent',
      repo: { name: 'FOSTERHQ/foster-website' },
      created_at: '2026-12-26T10:17:54Z',
      payload: { ref: 'refs/heads/main' },
    },
    {
      type: 'PushEvent',
      repo: { name: 'ayanvanani07/ayanvanani07' },
      created_at: '2026-12-29T11:00:00Z',
      payload: { ref: 'refs/heads/main' },
    },
    {
      type: 'PushEvent',
      repo: { name: 'FOSTERHQ/foster-website' },
      created_at: '2026-12-26T12:10:48Z',
      payload: { ref: 'refs/heads/main' },
    },
    {
      type: 'PushEvent',
      repo: { name: 'ayanvanani07/DevStation' },
      created_at: '2026-12-24T03:17:55Z',
      payload: { ref: 'refs/heads/main', size: 3 },
    },
    {
      type: 'WatchEvent',
      repo: { name: 'FOSTERHQ/foster-website' },
      created_at: '2026-12-24T10:27:42Z',
      payload: { action: 'started' },
    },
  ];

  const grouped = groupAndSortEvents(events, { username: 'ayanvanani07' });
  assert.equal(grouped.length, 3);
  assert.equal(grouped[0].event.repo.name, 'FOSTERHQ/foster-website');
  assert.equal(grouped[0].event.created_at, '2026-12-26T12:10:48Z');
  assert.equal(grouped[0].eventCount, 2);

  const lines = formatActivityLines(events, {
    username: 'ayanvanani07',
    now: new Date('2026-12-29T12:00:00Z'),
  });
  assert.equal(lines.length, 3);
  assert.match(lines[0], /Pushed \*\*2 updates\*\* to \[\*\*FOSTERHQ\/foster-website\*\*\]/);
  assert.match(lines[0], /\(`main`\)/);
  assert.match(lines[1], /Starred \[\*\*FOSTERHQ\/foster-website\*\*\]/);
  assert.match(lines[2], /Pushed \*\*3 commits\*\* to \[\*\*ayanvanani07\/DevStation\*\*\]/);
});

test('formatActivityLines formats PRs, issues, releases, and cross-year dates', () => {
  const events = [
    {
      type: 'PullRequestEvent',
      repo: { name: 'acme/app' },
      created_at: '2025-12-30T10:00:00Z',
      payload: {
        action: 'opened',
        number: 42,
        pull_request: { html_url: 'https://github.com/acme/app/pull/42' },
      },
    },
    {
      type: 'ReleaseEvent',
      repo: { name: 'acme/app' },
      created_at: '2026-12-01T10:00:00Z',
      payload: {
        release: {
          tag_name: 'v1.2.0',
          html_url: 'https://github.com/acme/app/releases/tag/v1.2.0',
        },
      },
    },
  ];

  const lines = formatActivityLines(events, {
    username: 'ayanvanani07',
    now: new Date('2026-12-29T12:00:00Z'),
  });
  assert.equal(lines.length, 2);
  assert.match(lines[0], /Released \[\*\*v1\.2\.0\*\*\]/);
  assert.match(lines[1], /Opened PR \[#42\]/);
  assert.match(lines[1], /Dec 30, 2025/);
});

test('parseContributionsHtml and calculateContributionMetrics compute accurate streaks', () => {
  const sampleHtml = `
    <h2>287 contributions in the last year</h2>
    <table><tbody><tr>
      <td data-date="2026-12-26" id="contribution-day-component-0-0" data-level="0"></td>
      <tool-tip for="contribution-day-component-0-0">No contributions on December 26th.</tool-tip>
      <td data-date="2026-12-27" id="contribution-day-component-0-1" data-level="4"></td>
      <tool-tip for="contribution-day-component-0-1">13 contributions on December 27th.</tool-tip>
      <td id="contribution-day-component-0-2" data-level="1" data-date="2026-12-28"></td>
      <tool-tip for="contribution-day-component-0-2">1 contribution on December 28th.</tool-tip>
      <td data-date="2026-12-29" id="contribution-day-component-0-3" data-level="0"></td>
      <tool-tip for="contribution-day-component-0-3">No contributions on December 29th.</tool-tip>
    </tr></tbody></table>
  `;

  const parsed = parseContributionsHtml(sampleHtml);
  assert.equal(parsed.totalHint, 287);
  assert.equal(parsed.days.length, 4);
  assert.equal(parsed.days[1].count, 13);
  assert.equal(parsed.days[2].count, 1);

  const metrics = calculateContributionMetrics(
    parsed.days,
    parsed.totalHint,
    '2026-12-29'
  );
  assert.equal(metrics.totalContributions, 287);
  assert.equal(metrics.activeDays, 2);
  assert.equal(metrics.currentStreak, 2);
  assert.equal(metrics.longestStreak, 2);
  assert.deepEqual(metrics.maxDay, { date: '2026-12-27', count: 13 });
});

test('aggregateLanguages sums bytes and collapses tail into Other', () => {
  const result = aggregateLanguages(
    [
      { Python: 600, JavaScript: 300, HTML: 50 },
      { Python: 400, CSS: 20, TypeScript: 15, SCSS: 10, Shell: 5 },
    ],
    4
  );

  assert.equal(result.totalBytes, 1400);
  assert.equal(result.languages.length, 4);
  assert.equal(result.languages[0].name, 'Python');
  assert.equal(result.languages[1].name, 'JavaScript');
  assert.equal(result.languages[3].name, 'Other');
  const totalPct = result.languages.reduce((s, l) => s + l.percentage, 0);
  assert.ok(Math.abs(totalPct - 100) < 0.001);
});

test('SVG renderers escape XML characters and render both light and dark themes', () => {
  assert.equal(escapeXml('<a&b"c\'d>'), '&lt;a&amp;b&quot;c&#39;d&gt;');

  const bannerSvg = renderBannerCard({ name: 'Ayan & <Dev>' }, 'dark');
  assert.match(bannerSvg, /^<svg /);
  assert.match(bannerSvg, /Ayan &amp; &lt;Dev&gt;/);

  const statsSvg = renderStatsCard(
    {
      username: 'ayan<test>',
      totalContributions: 287,
      activeDays: 65,
      currentStreak: 4,
      longestStreak: 12,
      totalStars: 133,
      publicRepos: 33,
      followers: 4,
      sinceYear: 2024,
    },
    'light'
  );
  assert.match(statsSvg, /^<svg /);
  assert.match(statsSvg, /@ayan&lt;test&gt;/);
  assert.match(statsSvg, /#ffffff/);

  const langSvg = renderLanguagesCard(
    {
      repoCount: 10,
      languages: [{ name: 'Python', bytes: 1000, percentage: 100, color: '#3572A5' }],
    },
    'dark'
  );
  assert.match(langSvg, /100\.0%/);

  const contribSvg = renderContributionsCard(
    {
      totalContributions: 10,
      maxDay: { date: '2026-12-27', count: 5 },
      days: [
        { date: '2026-12-20', level: 1, count: 2 },
        { date: '2026-12-27', level: 4, count: 5 },
      ],
    },
    { themeName: 'dark', syncedAt: '29 Dec 2026, 5:00 pm' }
  );
  assert.match(contribSvg, /Peak day: 5 contributions/);
  assert.match(contribSvg, /Synced 29 Dec 2026, 5:00 pm IST/);
});

test('replaceMarkedSection replaces marker block safely and throws on missing markers', () => {
  const doc = '# Title\n<!-- ACTIVITY:START -->\nold\n<!-- ACTIVITY:END -->\nFooter\n';
  const out = replaceMarkedSection(
    doc,
    '<!-- ACTIVITY:START -->',
    '<!-- ACTIVITY:END -->',
    '- new item ($100)'
  );
  assert.equal(
    out,
    '# Title\n<!-- ACTIVITY:START -->\n- new item ($100)\n<!-- ACTIVITY:END -->\nFooter\n'
  );

  assert.throws(
    () =>
      replaceMarkedSection(
        '# No markers',
        '<!-- ACTIVITY:START -->',
        '<!-- ACTIVITY:END -->',
        'x'
      ),
    /Markers .* not found/
  );
});

test('parseGraphQLUserSummary extracts profile, authored stars, and language bytes', () => {
  const summary = parseGraphQLUserSummary(
    {
      login: 'ayanvanani07',
      name: 'Ayan Vanani',
      bio: 'Dev',
      websiteUrl: 'https://ayanvanani.vercel.app',
      createdAt: '2024-06-10T11:26:46Z',
      followers: { totalCount: 4 },
      following: { totalCount: 6 },
      repositories: {
        totalCount: 3,
        nodes: [
          {
            name: 'DevStation',
            isFork: false,
            isArchived: false,
            stargazerCount: 5,
            languages: {
              edges: [
                { size: 600, node: { name: 'Python' } },
                { size: 400, node: { name: 'JavaScript' } },
              ],
            },
          },
          {
            name: 'ayanvanani07',
            isFork: false,
            isArchived: false,
            stargazerCount: 5,
            languages: { edges: [] },
          },
          {
            name: 'SomeFork',
            isFork: true,
            isArchived: false,
            stargazerCount: 10,
            languages: { edges: [{ size: 9999, node: { name: 'Rust' } }] },
          },
        ],
      },
    },
    'ayanvanani07'
  );

  assert.equal(summary.profile.publicRepos, 3);
  assert.equal(summary.totalStars, 10);
  assert.equal(summary.languageStats.repoCount, 1);
  assert.equal(summary.languageStats.languages[0].name, 'Python');
  assert.equal(summary.languageStats.languages[0].percentage, 60);
});

test('fetchContributions throws instead of returning empty metrics when network fails', async () => {
  const failingClient = createGitHubClient({
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });

  await assert.rejects(
    () => failingClient.fetchContributions('ayanvanani07'),
    /network down/
  );
});
