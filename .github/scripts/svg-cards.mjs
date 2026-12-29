/**
 * Self-hosted, theme-adaptive SVG card generators for GitHub profile READMEs.
 * Supports light and dark themes matching GitHub's native palette.
 */

export const THEMES = {
  dark: {
    bg: '#0d1117',
    surface: '#161b22',
    border: '#30363d',
    borderSubtle: '#21262d',
    text: '#f0f6fc',
    muted: '#8b949e',
    subtle: '#6e7681',
    accent: '#3fb950',
    pillBg: '#1c2128',
    barTrack: '#21262d',
    heat: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'],
  },
  light: {
    bg: '#ffffff',
    surface: '#f6f8fa',
    border: '#d0d7de',
    borderSubtle: '#e5e9ef',
    text: '#1f2328',
    muted: '#59636e',
    subtle: '#6e7681',
    accent: '#1a7f37',
    pillBg: '#eff2f5',
    barTrack: '#eaeef2',
    heat: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
  },
};

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO_STACK =
  "ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, monospace";

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(n) {
  return new Intl.NumberFormat('en-US').format(Number(n) || 0);
}

function formatShortDate(isoDate) {
  if (!isoDate) return '—';
  const d = new Date(`${isoDate}T00:00:00Z`);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function getTheme(name) {
  return THEMES[name] || THEMES.dark;
}

function truncateLabel(text, maxLen = 16) {
  const s = String(text ?? '');
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

/**
 * Render the minimalist Hero Banner SVG card (896x164) with subtle dot-matrix backdrop.
 */
export function renderBannerCard(
  {
    name = 'Ayan Vanani',
    headline = 'Full-Stack Developer · React.js · UI/UX Engineering · 3D Web',
    location = 'Surat, Gujarat, India',
    website = 'ayanvanani.vercel.app',
    stackLine = 'React.js · Python · FastAPI · Node.js · Three.js · GSAP',
  } = {},
  themeName = 'dark'
) {
  const t = getTheme(themeName);
  const dotColor = themeName === 'dark' ? '#30363d' : '#d0d7de';

  return `<svg width="896" height="164" viewBox="0 0 896 164" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(name)} — ${escapeXml(headline)}">
  <defs>
    <pattern id="hero-dots-${themeName}" width="20" height="20" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="${dotColor}" opacity="0.45" />
    </pattern>
  </defs>
  <rect x="0.5" y="0.5" width="895" height="163" rx="14" fill="${t.bg}" stroke="${t.border}" />
  <rect x="1" y="1" width="894" height="162" rx="13.5" fill="url(#hero-dots-${themeName})" />
  <rect x="28" y="22" width="186" height="24" rx="12" fill="${t.surface}" stroke="${t.borderSubtle}" />
  <circle cx="42" cy="34" r="4" fill="${t.accent}" />
  <text x="53" y="38" font-family="${FONT_STACK}" font-size="11" font-weight="600" fill="${t.muted}">${escapeXml(location)}</text>
  <rect x="708" y="22" width="160" height="24" rx="12" fill="${t.surface}" stroke="${t.borderSubtle}" />
  <text x="788" y="38" text-anchor="middle" font-family="${MONO_STACK}" font-size="11" fill="${t.muted}">${escapeXml(website)}</text>
  <text x="28" y="88" font-family="${FONT_STACK}" font-size="32" font-weight="800" letter-spacing="-0.02em" fill="${t.text}">${escapeXml(name)}</text>
  <text x="28" y="114" font-family="${FONT_STACK}" font-size="14.5" font-weight="500" fill="${t.muted}">${escapeXml(headline)}</text>
  <line x1="28" y1="128" x2="868" y2="128" stroke="${t.borderSubtle}" />
  <text x="28" y="147" font-family="${MONO_STACK}" font-size="11.5" fill="${t.subtle}">${escapeXml(stackLine)}</text>
</svg>`;
}

/**
 * Render the 2x2 Bento GitHub Overview SVG card (440x206).
 */
export function renderStatsCard(stats, themeName = 'dark') {
  const t = getTheme(themeName);
  const tiles = [
    {
      label: 'CONTRIBUTIONS (1Y)',
      value: formatNumber(stats.totalContributions),
      sub: `${formatNumber(stats.activeDays)} active days`,
      x: 20,
      y: 62,
    },
    {
      label: 'CURRENT STREAK',
      value: `${stats.currentStreak}d`,
      sub: `Best streak: ${stats.longestStreak}d`,
      x: 226,
      y: 62,
    },
    {
      label: 'TOTAL STARS',
      value: formatNumber(stats.totalStars),
      sub: `${formatNumber(stats.publicRepos)} public repos`,
      x: 20,
      y: 128,
    },
    {
      label: 'FOLLOWERS',
      value: formatNumber(stats.followers),
      sub: `Member since ${stats.sinceYear || 2024}`,
      x: 226,
      y: 128,
    },
  ];

  const tileMarkup = tiles
    .map(
      (tile) => `
    <g transform="translate(${tile.x}, ${tile.y})">
      <rect width="194" height="56" rx="8" fill="${t.surface}" stroke="${t.borderSubtle}" />
      <text x="12" y="18" font-family="${FONT_STACK}" font-size="10" font-weight="600" letter-spacing="0.06em" fill="${t.muted}">${escapeXml(tile.label)}</text>
      <text x="12" y="39" font-family="${FONT_STACK}" font-size="18" font-weight="700" fill="${t.text}">${escapeXml(tile.value)}</text>
      <text x="182" y="39" text-anchor="end" font-family="${FONT_STACK}" font-size="11" fill="${t.subtle}">${escapeXml(tile.sub)}</text>
    </g>`
    )
    .join('');

  return `<svg width="440" height="206" viewBox="0 0 440 206" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="GitHub Overview for ${escapeXml(stats.username)}">
  <rect x="0.5" y="0.5" width="439" height="205" rx="12" fill="${t.bg}" stroke="${t.border}" />
  <circle cx="28" cy="30" r="4" fill="${t.accent}" />
  <text x="40" y="35" font-family="${FONT_STACK}" font-size="14" font-weight="700" fill="${t.text}">GitHub Overview</text>
  <rect x="316" y="17" width="104" height="24" rx="12" fill="${t.pillBg}" stroke="${t.borderSubtle}" />
  <text x="368" y="33" text-anchor="middle" font-family="${MONO_STACK}" font-size="11" fill="${t.muted}">@${escapeXml(stats.username)}</text>
  <line x1="20" y1="50" x2="420" y2="50" stroke="${t.borderSubtle}" />
  ${tileMarkup}
</svg>`;
}

/**
 * Render the Top Languages SVG card (440x206) with stacked progress bar and legend.
 */
export function renderLanguagesCard(languageData, themeName = 'dark') {
  const t = getTheme(themeName);
  const items = (languageData.languages || []).slice(0, 6);

  // Build stacked progress bar segments inside a rounded clipPath.
  const barWidth = 400;
  let offsetX = 0;
  const segments = items
    .map((lang, idx) => {
      const isLast = idx === items.length - 1;
      const segW = isLast
        ? Math.max(0, barWidth - offsetX)
        : Math.max(2, (lang.percentage / 100) * barWidth);
      const rect = `<rect x="${offsetX.toFixed(2)}" y="0" width="${segW.toFixed(2)}" height="10" fill="${escapeXml(lang.color)}" />`;
      offsetX += segW;
      return rect;
    })
    .join('');

  // 2 columns x 3 rows legend
  const legendMarkup = items
    .map((lang, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 20 + col * 204;
      const y = 94 + row * 28;
      return `
    <g transform="translate(${x}, ${y})">
      <rect width="194" height="22" rx="6" fill="${t.surface}" stroke="${t.borderSubtle}" />
      <circle cx="13" cy="11" r="4.5" fill="${escapeXml(lang.color)}" />
      <text x="25" y="15" font-family="${FONT_STACK}" font-size="11.5" font-weight="600" fill="${t.text}">${escapeXml(truncateLabel(lang.name, 16))}</text>
      <text x="184" y="15" text-anchor="end" font-family="${MONO_STACK}" font-size="11" fill="${t.muted}">${lang.percentage.toFixed(1)}%</text>
    </g>`;
    })
    .join('');

  const emptyState =
    items.length === 0
      ? `<text x="220" y="128" text-anchor="middle" font-family="${FONT_STACK}" font-size="12" fill="${t.muted}">No language data available yet.</text>`
      : '';

  return `<svg width="440" height="206" viewBox="0 0 440 206" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Top Languages">
  <defs>
    <clipPath id="lang-bar-clip-${themeName}">
      <rect x="0" y="0" width="${barWidth}" height="10" rx="5" />
    </clipPath>
  </defs>
  <rect x="0.5" y="0.5" width="439" height="205" rx="12" fill="${t.bg}" stroke="${t.border}" />
  <text x="20" y="35" font-family="${FONT_STACK}" font-size="14" font-weight="700" fill="${t.text}">Top Languages</text>
  <rect x="304" y="17" width="116" height="24" rx="12" fill="${t.pillBg}" stroke="${t.borderSubtle}" />
  <text x="362" y="33" text-anchor="middle" font-family="${FONT_STACK}" font-size="11" fill="${t.muted}">${formatNumber(languageData.repoCount || 0)} repositories</text>
  <line x1="20" y1="50" x2="420" y2="50" stroke="${t.borderSubtle}" />
  <g transform="translate(20, 66)">
    <rect width="${barWidth}" height="10" rx="5" fill="${t.barTrack}" />
    <g clip-path="url(#lang-bar-clip-${themeName})">
      ${segments}
    </g>
  </g>
  ${legendMarkup}
  ${emptyState}
  <text x="20" y="191" font-family="${FONT_STACK}" font-size="10.5" fill="${t.subtle}">Measured by codebase byte distribution across owned non-fork repositories</text>
</svg>`;
}

/**
 * Render the 52-week Contribution Activity Heatmap SVG card (896x198).
 */
export function renderContributionsCard(
  contrib,
  { themeName = 'dark', syncedAt = '' } = {}
) {
  const t = getTheme(themeName);
  const days = contrib.days || [];

  const gridStartX = 62;
  const gridStartY = 72;
  const step = 15;
  const cellSize = 12;

  // Group into Sunday-start columns matching GitHub's native calendar grid.
  const cells = [];
  const rawMonthLabels = [];
  let col = 0;
  let lastMonth = '';

  for (let i = 0; i < days.length; i += 1) {
    const day = days[i];
    const d = new Date(`${day.date}T00:00:00Z`);
    const weekday = d.getUTCDay(); // 0 = Sun ... 6 = Sat
    if (i > 0 && weekday === 0) {
      col += 1;
    }
    const monthName = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    if (weekday === 0 && monthName !== lastMonth) {
      rawMonthLabels.push({ col, label: monthName });
      lastMonth = monthName;
    }
    cells.push({
      x: gridStartX + col * step,
      y: gridStartY + weekday * step,
      level: Math.max(0, Math.min(4, day.level || 0)),
      date: day.date,
      count: day.count || 0,
    });
  }

  // Keep only last 53 columns if leap/boundary creates 54 columns.
  const maxCol = cells.reduce((m, c) => Math.max(m, Math.round((c.x - gridStartX) / step)), 0);
  const shiftCols = Math.max(0, maxCol - 52);

  // Drop overlapping month labels (e.g. partial month at col 0 followed closely by col 1).
  const monthLabels = rawMonthLabels
    .filter((m) => m.col >= shiftCols && m.col - shiftCols < 52)
    .filter((m, idx, arr) => idx === arr.length - 1 || arr[idx + 1].col - m.col >= 3);

  const cellRects = cells
    .filter((c) => Math.round((c.x - gridStartX) / step) >= shiftCols)
    .map((c) => {
      const x = c.x - shiftCols * step;
      return `<rect x="${x}" y="${c.y}" width="${cellSize}" height="${cellSize}" rx="2.5" fill="${t.heat[c.level]}"><title>${escapeXml(`${c.count} ${c.count === 1 ? 'contribution' : 'contributions'} on ${c.date}`)}</title></rect>`;
    })
    .join('');

  const monthsMarkup = monthLabels
    .filter((m) => m.col >= shiftCols)
    .map((m) => {
      const x = gridStartX + (m.col - shiftCols) * step;
      return `<text x="${x}" y="62" font-family="${FONT_STACK}" font-size="10" fill="${t.subtle}">${escapeXml(m.label)}</text>`;
    })
    .join('');

  const weekdayLabels = [
    { row: 1, text: 'Mon' },
    { row: 3, text: 'Wed' },
    { row: 5, text: 'Fri' },
  ]
    .map(
      (w) =>
        `<text x="24" y="${gridStartY + w.row * step + 9.5}" font-family="${FONT_STACK}" font-size="10" fill="${t.subtle}">${w.text}</text>`
    )
    .join('');

  const legendSquares = t.heat
    .map(
      (color, idx) =>
        `<rect x="${760 + idx * 14}" y="22" width="10" height="10" rx="2" fill="${color}" />`
    )
    .join('');

  const peakLabel =
    contrib.maxDay?.count > 0
      ? `Peak day: ${contrib.maxDay.count} contributions (${formatShortDate(contrib.maxDay.date)})`
      : 'No peak recorded yet';

  return `<svg width="896" height="202" viewBox="0 0 896 202" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Contribution Activity Heatmap">
  <rect x="0.5" y="0.5" width="895" height="201" rx="12" fill="${t.bg}" stroke="${t.border}" />
  <text x="24" y="32" font-family="${FONT_STACK}" font-size="14" font-weight="700" fill="${t.text}">Contribution Activity</text>
  <text x="184" y="32" font-family="${FONT_STACK}" font-size="12" fill="${t.muted}">· ${formatNumber(contrib.totalContributions)} contributions in the last year</text>
  <text x="752" y="31" text-anchor="end" font-family="${FONT_STACK}" font-size="10" fill="${t.subtle}">Less</text>
  ${legendSquares}
  <text x="836" y="31" font-family="${FONT_STACK}" font-size="10" fill="${t.subtle}">More</text>
  <line x1="24" y1="46" x2="872" y2="46" stroke="${t.borderSubtle}" />
  ${monthsMarkup}
  ${weekdayLabels}
  ${cellRects}
  <text x="24" y="189" font-family="${FONT_STACK}" font-size="10.5" fill="${t.subtle}">${escapeXml(peakLabel)}</text>
  <text x="872" y="189" text-anchor="end" font-family="${FONT_STACK}" font-size="10.5" fill="${t.subtle}">${syncedAt ? escapeXml(`Synced ${syncedAt} IST`) : ''}</text>
</svg>`;
}
