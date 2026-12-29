/**
 * Pure event sorting, deduplication/grouping, and Markdown formatting
 * for GitHub public activity feeds.
 */

export function capitalize(str = '') {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

export function extractBranch(ref = '') {
  return ref.replace(/^refs\/(heads|tags)\//, '');
}

export function formatEventDate(
  isoString,
  { timeZone = 'Asia/Kolkata', now = new Date() } = {}
) {
  const date = new Date(isoString);
  const yearFormatter = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    timeZone,
  });
  const includeYear = yearFormatter.format(date) !== yearFormatter.format(now);

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
    timeZone,
  });
}

function getGroupingKey(event) {
  const repo = event.repo?.name || '';
  switch (event.type) {
    case 'PushEvent':
      return `PushEvent:${repo}:${extractBranch(event.payload?.ref)}`;
    case 'CreateEvent':
      return `CreateEvent:${repo}:${event.payload?.ref_type || 'repo'}:${event.payload?.ref || ''}`;
    case 'DeleteEvent':
      return `DeleteEvent:${repo}:${event.payload?.ref_type || 'ref'}:${event.payload?.ref || ''}`;
    case 'WatchEvent':
    case 'ForkEvent':
    case 'PublicEvent':
      return `${event.type}:${repo}`;
    case 'PullRequestEvent':
      return `PullRequestEvent:${repo}:${event.payload?.number || ''}:${event.payload?.action || ''}`;
    case 'IssuesEvent':
      return `IssuesEvent:${repo}:${event.payload?.issue?.number || event.payload?.number || ''}:${event.payload?.action || ''}`;
    default:
      return `${event.type}:${repo}:${event.id || event.created_at}`;
  }
}

function getCommitCount(event) {
  return event.payload?.size ?? event.payload?.commits?.length ?? 0;
}

/**
 * Sort events strictly newest-first and collapse noisy repeated events
 * (such as rapid consecutive pushes to the same repo & branch).
 */
export function groupAndSortEvents(
  events,
  { username = '', ignoreProfileRepo = true } = {}
) {
  const profileRepo = `${username}/${username}`.toLowerCase();
  const sorted = [...events]
    .filter((e) => {
      const repo = e.repo?.name;
      if (!repo) return false;
      if (ignoreProfileRepo && repo.toLowerCase() === profileRepo) return false;
      return true;
    })
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  const grouped = new Map();
  for (const event of sorted) {
    const key = getGroupingKey(event);
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        event,
        eventCount: 1,
        commitCount: getCommitCount(event),
      });
    } else {
      existing.eventCount += 1;
      existing.commitCount += getCommitCount(event);
    }
  }

  return [...grouped.values()];
}

export function formatGroupedEvent(
  entry,
  { timeZone = 'Asia/Kolkata', now = new Date() } = {}
) {
  const { event, eventCount, commitCount } = entry;
  const repo = event.repo?.name;
  if (!repo) return null;

  const repoLink = `[**${repo}**](https://github.com/${repo})`;
  const date = formatEventDate(event.created_at, { timeZone, now });

  switch (event.type) {
    case 'PushEvent': {
      const branch = extractBranch(event.payload?.ref);
      const branchLabel = branch ? ` (\`${branch}\`)` : '';
      let summary = 'Pushed updates to';
      if (commitCount > 0) {
        summary = `Pushed **${commitCount} ${commitCount === 1 ? 'commit' : 'commits'}** to`;
      } else if (eventCount > 1) {
        summary = `Pushed **${eventCount} updates** to`;
      }
      return `- 🔨 ${summary} ${repoLink}${branchLabel} · *${date}*`;
    }
    case 'CreateEvent': {
      const refType = event.payload?.ref_type || 'repository';
      const ref = event.payload?.ref ? ` \`${event.payload.ref}\`` : '';
      return `- ✨ Created ${refType}${ref} in ${repoLink} · *${date}*`;
    }
    case 'DeleteEvent': {
      const refType = event.payload?.ref_type || 'branch';
      const ref = event.payload?.ref ? ` \`${event.payload.ref}\`` : '';
      return `- 🧹 Deleted ${refType}${ref} in ${repoLink} · *${date}*`;
    }
    case 'PullRequestEvent': {
      const action = capitalize(event.payload?.action || 'updated');
      const num = event.payload?.number || event.payload?.pull_request?.number;
      const prUrl =
        event.payload?.pull_request?.html_url ||
        `https://github.com/${repo}/pulls`;
      const ref = num ? ` [#${num}](${prUrl})` : '';
      return `- 🔀 ${action} PR${ref} in ${repoLink} · *${date}*`;
    }
    case 'PullRequestReviewEvent': {
      const num = event.payload?.pull_request?.number;
      const prUrl =
        event.payload?.pull_request?.html_url ||
        `https://github.com/${repo}/pulls`;
      const ref = num ? ` [#${num}](${prUrl})` : '';
      return `- 👀 Reviewed PR${ref} in ${repoLink} · *${date}*`;
    }
    case 'IssuesEvent': {
      const action = capitalize(event.payload?.action || 'updated');
      const num = event.payload?.issue?.number || event.payload?.number;
      const issueUrl =
        event.payload?.issue?.html_url || `https://github.com/${repo}/issues`;
      const ref = num ? ` [#${num}](${issueUrl})` : '';
      return `- 🐛 ${action} issue${ref} in ${repoLink} · *${date}*`;
    }
    case 'IssueCommentEvent': {
      const num = event.payload?.issue?.number;
      const url =
        event.payload?.comment?.html_url ||
        event.payload?.issue?.html_url ||
        `https://github.com/${repo}/issues`;
      const ref = num ? ` [#${num}](${url})` : '';
      return `- 💬 Commented on${ref} in ${repoLink} · *${date}*`;
    }
    case 'ReleaseEvent': {
      const tag = event.payload?.release?.tag_name || 'a new version';
      const relUrl = event.payload?.release?.html_url || `https://github.com/${repo}/releases`;
      return `- 🚀 Released [**${tag}**](${relUrl}) in ${repoLink} · *${date}*`;
    }
    case 'PublicEvent':
      return `- 🌐 Open-sourced ${repoLink} · *${date}*`;
    case 'WatchEvent':
      return `- ⭐ Starred ${repoLink} · *${date}*`;
    case 'ForkEvent':
      return `- 🍴 Forked ${repoLink} · *${date}*`;
    default:
      return null;
  }
}

export function formatActivityLines(
  events,
  { username = '', maxItems = 6, timeZone = 'Asia/Kolkata', now = new Date() } = {}
) {
  const grouped = groupAndSortEvents(events, { username });
  return grouped
    .map((entry) => formatGroupedEvent(entry, { timeZone, now }))
    .filter(Boolean)
    .slice(0, maxItems);
}
