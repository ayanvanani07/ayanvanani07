import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGitHubClient } from './github-api.mjs';
import { formatActivityLines } from './activity.mjs';
import {
  renderBannerCard,
  renderStatsCard,
  renderLanguagesCard,
  renderContributionsCard,
} from './svg-cards.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const ACTIVITY_START = '<!-- ACTIVITY:START -->';
const ACTIVITY_END = '<!-- ACTIVITY:END -->';

/**
 * Replace content between two HTML comment markers without regex-escaping hazards.
 */
export function replaceMarkedSection(content, startMarker, endMarker, replacementBody) {
  const startIdx = content.indexOf(startMarker);
  const endIdx = content.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Markers ${startMarker} and ${endMarker} not found in README.md`);
  }

  const before = content.slice(0, startIdx + startMarker.length);
  const after = content.slice(endIdx);
  return `${before}\n${replacementBody}\n${after}`;
}

export function buildActivityBlock(events, { username, syncedAt, maxItems = 6 }) {
  const lines = formatActivityLines(events, {
    username,
    maxItems,
    timeZone: 'Asia/Kolkata',
  });

  return [
    ...(lines.length > 0 ? lines : ['- *No recent public activity yet.*']),
    '',
    `<sub>Last updated automatically: ${syncedAt} IST</sub>`,
  ].join('\n');
}

export async function syncProfile({
  username = process.env.GITHUB_REPOSITORY_OWNER || 'ayanvanani07',
  token = process.env.GH_PAT || process.env.GITHUB_TOKEN || '',
  repoRoot = REPO_ROOT,
  dryRun = process.argv.includes('--dry-run'),
} = {}) {
  const client = createGitHubClient({ token });
  const preferGraphQL = Boolean(process.env.GH_PAT);

  let profile;
  let totalStars;
  let languageStats;

  const gqlSummary = token ? await client.fetchSummaryGraphQL(username).catch(() => null) : null;

  const [events, contributions] = await Promise.all([
    client.fetchPublicEvents(username),
    client.fetchContributions(username, { preferGraphQL }),
  ]);

  if (gqlSummary) {
    profile = gqlSummary.profile;
    totalStars = gqlSummary.totalStars;
    languageStats = gqlSummary.languageStats;
  } else {
    const [restProfile, repos] = await Promise.all([
      client.fetchProfile(username),
      client.fetchOwnedRepos(username),
    ]);
    profile = restProfile;
    totalStars = repos
      .filter((r) => !r.fork)
      .reduce((sum, r) => sum + (r.stars || 0), 0);
    languageStats = await client.fetchLanguageStats(repos, username);
  }

  const syncedAt = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });

  const statsPayload = {
    username: profile.login,
    totalContributions: contributions.totalContributions,
    activeDays: contributions.activeDays,
    currentStreak: contributions.currentStreak,
    longestStreak: contributions.longestStreak,
    totalStars,
    publicRepos: profile.publicRepos,
    followers: profile.followers,
    sinceYear: profile.createdAt ? new Date(profile.createdAt).getUTCFullYear() : 2024,
  };

  const bannerPayload = {
    name: profile.name || 'Ayan Vanani',
    headline: 'Full-Stack Developer · React.js · UI/UX Engineering · 3D Web',
    location: 'Surat, Gujarat, India',
    website: profile.blog
      ? profile.blog.replace(/^https?:\/\//, '').replace(/\/$/, '')
      : 'ayanvanani.vercel.app',
    stackLine: 'React.js · TypeScript · Python · FastAPI · Node.js · Three.js · GSAP',
  };

  const assets = {
    'banner-dark.svg': renderBannerCard(bannerPayload, 'dark'),
    'banner-light.svg': renderBannerCard(bannerPayload, 'light'),
    'stats-dark.svg': renderStatsCard(statsPayload, 'dark'),
    'stats-light.svg': renderStatsCard(statsPayload, 'light'),
    'languages-dark.svg': renderLanguagesCard(languageStats, 'dark'),
    'languages-light.svg': renderLanguagesCard(languageStats, 'light'),
    'contributions-dark.svg': renderContributionsCard(contributions, {
      themeName: 'dark',
      syncedAt,
    }),
    'contributions-light.svg': renderContributionsCard(contributions, {
      themeName: 'light',
      syncedAt,
    }),
  };

  const readmePath = path.join(repoRoot, 'README.md');
  const readme = fs.readFileSync(readmePath, 'utf8');
  const activityBody = buildActivityBlock(events, { username, syncedAt });
  const updatedReadme = replaceMarkedSection(
    readme,
    ACTIVITY_START,
    ACTIVITY_END,
    activityBody
  );

  if (!dryRun) {
    const assetsDir = path.join(repoRoot, '.github', 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    for (const [filename, svg] of Object.entries(assets)) {
      fs.writeFileSync(path.join(assetsDir, filename), `${svg}\n`, 'utf8');
    }
    fs.writeFileSync(readmePath, updatedReadme, 'utf8');
  }

  return {
    stats: statsPayload,
    topLanguages: languageStats.languages,
    activityPreview: activityBody,
    assetFiles: Object.keys(assets),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncProfile()
    .then((result) => {
      console.log(
        `Synced @${result.stats.username}: ${result.stats.totalContributions} contributions, ${result.stats.totalStars} stars, ${result.assetFiles.length} SVG cards.`
      );
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
