/**
 * GitHub REST, GraphQL, and public contribution calendar data fetchers.
 * Uses pure Node.js built-ins with graceful fallbacks when unauthenticated.
 */

const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
const DEFAULT_TIMEOUT_MS = 15_000;

export const LANGUAGE_COLORS = {
  Python: '#3572A5',
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  HTML: '#e34c26',
  CSS: '#663399',
  SCSS: '#c6538c',
  Sass: '#a53b70',
  PHP: '#4F5D95',
  Shell: '#89e051',
  Go: '#00ADD8',
  Rust: '#dea584',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Dart: '#00B4AB',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Mako: '#7e858d',
  'Jupyter Notebook': '#DA5B0B',
  Dockerfile: '#384d54',
};

const COUNT_IN_TOOLTIP_RE = /^(\d+)\s+contribution/;

/**
 * Parse a contribution day HTML fragment from github.com/users/{user}/contributions.
 * Extracts dates, levels (0-4), daily counts, and the headline total if present.
 */
export function parseContributionsHtml(html) {
  const tooltips = new Map();
  const tooltipRe = /<tool-tip\b([^>]*)>([^<]*)<\/tool-tip>/g;
  for (const match of html.matchAll(tooltipRe)) {
    const attrs = match[1];
    const forMatch = attrs.match(/\bfor="([^"]+)"/);
    if (!forMatch) continue;
    const text = match[2].trim();
    const countMatch = text.match(COUNT_IN_TOOLTIP_RE);
    tooltips.set(forMatch[1], countMatch ? Number.parseInt(countMatch[1], 10) : 0);
  }

  const days = [];
  const tdRe = /<td\b([^>]*)>/g;
  for (const match of html.matchAll(tdRe)) {
    const attrs = match[1];
    const dateMatch = attrs.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/);
    if (!dateMatch) continue;
    const idMatch = attrs.match(/\bid="([^"]+)"/);
    const levelMatch = attrs.match(/\bdata-level="([0-4])"/);
    const id = idMatch?.[1];
    const level = levelMatch ? Number.parseInt(levelMatch[1], 10) : 0;
    const count = id && tooltips.has(id) ? tooltips.get(id) : level > 0 ? level : 0;

    days.push({
      date: dateMatch[1],
      level,
      count,
    });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));

  const headingMatch = html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/);
  const totalMatch = headingMatch?.[1]?.replace(/,/g, '').match(/(\d+)\s+contribution/i);
  const totalHint = totalMatch ? Number.parseInt(totalMatch[1], 10) : null;

  return { days, totalHint };
}

function addDaysIso(isoDate, deltaDays) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/**
 * Compute streak, active days, and peak metrics from sorted contribution days.
 */
export function calculateContributionMetrics(
  days,
  totalHint = null,
  todayIso = new Date().toISOString().slice(0, 10)
) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((d) => [d.date, d.count]));
  const summed = sorted.reduce((sum, d) => sum + d.count, 0);
  const totalContributions = totalHint ?? summed;

  let activeDays = 0;
  let longestStreak = 0;
  let running = 0;
  let prevActiveDate = null;
  let maxDay = { date: sorted[0]?.date || todayIso, count: 0 };

  for (const day of sorted) {
    if (day.count > 0) {
      activeDays += 1;
      running =
        prevActiveDate && addDaysIso(prevActiveDate, 1) === day.date ? running + 1 : 1;
      prevActiveDate = day.date;
      if (running > longestStreak) longestStreak = running;
      if (day.count > maxDay.count) {
        maxDay = { date: day.date, count: day.count };
      }
    } else {
      running = 0;
      prevActiveDate = null;
    }
  }

  // Current streak: walk backwards day by day from today (allowing 0 today before first commit).
  let currentStreak = 0;
  if (sorted.length > 0) {
    let cursor = todayIso;
    if ((byDate.get(cursor) ?? 0) === 0) {
      cursor = addDaysIso(cursor, -1);
    }
    while ((byDate.get(cursor) ?? 0) > 0) {
      currentStreak += 1;
      cursor = addDaysIso(cursor, -1);
    }
  }

  return {
    days: sorted,
    totalContributions,
    activeDays,
    currentStreak,
    longestStreak,
    maxDay,
  };
}

/**
 * Aggregate per-language byte counts across owned repositories into top-N + Other.
 */
export function aggregateLanguages(languageMaps, maxSlices = 6) {
  const totals = new Map();
  for (const map of languageMaps) {
    for (const [lang, bytes] of Object.entries(map || {})) {
      if (!bytes || bytes <= 0) continue;
      totals.set(lang, (totals.get(lang) || 0) + bytes);
    }
  }

  const totalBytes = [...totals.values()].reduce((a, b) => a + b, 0);
  if (totalBytes === 0) {
    return { totalBytes: 0, languages: [] };
  }

  const sorted = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({
      name,
      bytes,
      percentage: (bytes / totalBytes) * 100,
      color: LANGUAGE_COLORS[name] || '#8b949e',
    }));

  if (sorted.length <= maxSlices) {
    return { totalBytes, languages: sorted };
  }

  const head = sorted.slice(0, maxSlices - 1);
  const otherBytes = sorted.slice(maxSlices - 1).reduce((sum, item) => sum + item.bytes, 0);
  head.push({
    name: 'Other',
    bytes: otherBytes,
    percentage: (otherBytes / totalBytes) * 100,
    color: '#8b949e',
  });

  return { totalBytes, languages: head };
}

/**
 * Normalize GraphQL user + repository + language edge payloads into the shared model.
 */
export function parseGraphQLUserSummary(user, username, maxSlices = 6) {
  const profile = {
    login: user.login,
    name: user.name || user.login,
    bio: user.bio || '',
    blog: user.websiteUrl || '',
    followers: user.followers?.totalCount ?? 0,
    following: user.following?.totalCount ?? 0,
    publicRepos: user.repositories?.totalCount ?? 0,
    createdAt: user.createdAt,
  };

  const repoNodes = user.repositories?.nodes || [];
  const totalStars = repoNodes
    .filter((r) => !r.isFork)
    .reduce((sum, r) => sum + (r.stargazerCount ?? 0), 0);

  const nonForkOwned = repoNodes.filter(
    (r) =>
      !r.isFork &&
      !r.isArchived &&
      r.name.toLowerCase() !== username.toLowerCase()
  );

  const languageMaps = nonForkOwned.map((repo) => {
    const map = {};
    for (const edge of repo.languages?.edges || []) {
      if (edge?.node?.name && edge.size > 0) {
        map[edge.node.name] = edge.size;
      }
    }
    return map;
  });

  return {
    profile,
    totalStars,
    languageStats: {
      repoCount: nonForkOwned.length,
      ...aggregateLanguages(languageMaps, maxSlices),
    },
  };
}

/**
 * Run async tasks with bounded concurrency so REST fallbacks stay polite and fast.
 */
async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  }

  const count = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: count }, worker));
  return results;
}

export function createGitHubClient({
  token = '',
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  function apiHeaders(extra = {}) {
    return {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'ayanvanani07-profile-sync',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  }

  async function requestJson(url, init = {}) {
    const res = await fetchImpl(url, {
      ...init,
      headers: apiHeaders(init.headers),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`GitHub API ${res.status} ${res.statusText} (${url}): ${body.slice(0, 160)}`);
    }
    return res.json();
  }

  async function requestText(url) {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': 'ayanvanani07-profile-sync' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText} (${url})`);
    }
    return res.text();
  }

  async function fetchProfile(username) {
    const u = await requestJson(`${GITHUB_API_BASE}/users/${encodeURIComponent(username)}`);
    return {
      login: u.login,
      name: u.name || u.login,
      bio: u.bio || '',
      blog: u.blog || '',
      followers: u.followers ?? 0,
      following: u.following ?? 0,
      publicRepos: u.public_repos ?? 0,
      createdAt: u.created_at,
    };
  }

  async function fetchOwnedRepos(username) {
    const repos = [];
    for (let page = 1; page <= 10; page += 1) {
      const batch = await requestJson(
        `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner&sort=pushed&page=${page}`
      );
      repos.push(...batch);
      if (batch.length < 100) break;
    }

    return repos.map((r) => ({
      name: r.name,
      fullName: r.full_name,
      description: r.description,
      homepage: r.homepage,
      language: r.language,
      stars: r.stargazers_count ?? 0,
      forks: r.forks_count ?? 0,
      size: r.size ?? 0,
      fork: Boolean(r.fork),
      archived: Boolean(r.archived),
      pushedAt: r.pushed_at,
      htmlUrl: r.html_url,
    }));
  }

  async function fetchLanguageStats(repos, username, maxRepos = 30) {
    const candidates = repos
      .filter(
        (r) =>
          !r.fork &&
          !r.archived &&
          r.name.toLowerCase() !== username.toLowerCase()
      )
      .slice(0, maxRepos);

    try {
      const maps = await mapWithConcurrency(candidates, 5, (repo) =>
        requestJson(`${GITHUB_API_BASE}/repos/${repo.fullName}/languages`)
      );
      return {
        repoCount: candidates.length,
        ...aggregateLanguages(maps),
      };
    } catch (err) {
      // Fallback to primary repo language sizes if individual calls hit unauthenticated rate limits.
      const fallbackMaps = candidates
        .filter((r) => r.language && r.size > 0)
        .map((r) => ({ [r.language]: r.size * 1024 }));
      return {
        repoCount: candidates.length,
        ...aggregateLanguages(fallbackMaps),
        fallbackError: err.message,
      };
    }
  }

  async function fetchPublicEvents(username, perPage = 60) {
    const events = await requestJson(
      `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/events/public?per_page=${perPage}`
    );
    return [...events].sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
    );
  }

  async function fetchContributionsGraphQL(username) {
    if (!token) return null;
    const query = `
      query($login: String!) {
        user(login: $login) {
          contributionsCollection {
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays {
                  date
                  contributionCount
                  contributionLevel
                }
              }
            }
          }
        }
      }
    `;
    const res = await requestJson(GITHUB_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { login: username } }),
    });
    const cal = res?.data?.user?.contributionsCollection?.contributionCalendar;
    if (!cal) return null;

    const levelMap = {
      NONE: 0,
      FIRST_QUARTILE: 1,
      SECOND_QUARTILE: 2,
      THIRD_QUARTILE: 3,
      FOURTH_QUARTILE: 4,
    };

    const days = cal.weeks.flatMap((w) =>
      w.contributionDays.map((d) => ({
        date: d.date,
        count: d.contributionCount,
        level: levelMap[d.contributionLevel] ?? 0,
      }))
    );

    return calculateContributionMetrics(days, cal.totalContributions);
  }

  async function fetchContributions(username, { preferGraphQL = false } = {}) {
    let lastError = null;

    if (preferGraphQL && token) {
      try {
        const gql = await fetchContributionsGraphQL(username);
        if (gql && gql.days.length > 0) return gql;
      } catch (err) {
        lastError = err;
      }
    }

    try {
      const html = await requestText(
        `https://github.com/users/${encodeURIComponent(username)}/contributions`
      );
      const parsed = parseContributionsHtml(html);
      if (parsed.days.length > 0) {
        return calculateContributionMetrics(parsed.days, parsed.totalHint);
      }
      lastError = new Error('No contribution days found in GitHub contributions HTML');
    } catch (err) {
      lastError = err;
    }

    if (token) {
      const gql = await fetchContributionsGraphQL(username);
      if (gql && gql.days.length > 0) return gql;
    }

    throw lastError || new Error(`Unable to fetch contributions for ${username}`);
  }

  async function fetchSummaryGraphQL(username) {
    if (!token) return null;
    const query = `
      query($login: String!) {
        user(login: $login) {
          login
          name
          bio
          websiteUrl
          createdAt
          followers { totalCount }
          following { totalCount }
          repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, orderBy: { field: PUSHED_AT, direction: DESC }) {
            totalCount
            nodes {
              name
              isFork
              isArchived
              stargazerCount
              languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
                edges {
                  size
                  node { name }
                }
              }
            }
          }
        }
      }
    `;
    const res = await requestJson(GITHUB_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { login: username } }),
    });
    const user = res?.data?.user;
    return user ? parseGraphQLUserSummary(user, username) : null;
  }

  return {
    fetchProfile,
    fetchOwnedRepos,
    fetchLanguageStats,
    fetchSummaryGraphQL,
    fetchPublicEvents,
    fetchContributions,
  };
}
