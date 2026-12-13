const BROWSER_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const DEFAULT_TIMEOUT_MS = 15000;

const NOISE_PATTERN = /terms|privacy|disclaimer|sitemap|contact|about|login|home|archive/i;
const ACTION_LINK_PATTERN = /apply now|open in a new window|click here|view details|download/i;

export async function fetchHtml(url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': BROWSER_USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-IN,en;q=0.9',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  return await response.text();
}

export function isNoiseNotice(title, url = '') {
  const cleanTitle = (title || '').trim();
  if (!cleanTitle || cleanTitle.length < 8) return true;
  if (/^https?:\/\//i.test(cleanTitle)) return true;
  if (NOISE_PATTERN.test(cleanTitle)) return true;
  if (ACTION_LINK_PATTERN.test(cleanTitle)) return true;

  if (url) {
    try {
      const { pathname } = new URL(url);
      if (NOISE_PATTERN.test(pathname)) return true;
    } catch {
      return true;
    }
  }

  return false;
}

function cleanSlugPart(text) {
  return (text || '')
    .replace(/^\d+[\s.-]*/, '')
    .replace(/https?:\/\/\S+/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function slugifyTitle(org, title, date) {
  const cleanedOrg = (org || '').replace(/^\d+[\s.-]*/, '').trim();
  const cleanedTitle = (title || '').replace(/^\d+[\s.-]*/, '').trim();
  if (isNoiseNotice(cleanedTitle)) return '';

  const orgPart = cleanSlugPart(cleanedOrg).slice(0, 20).replace(/-+$/g, '');
  const titlePart = cleanSlugPart(cleanedTitle).slice(0, 36).replace(/-+$/g, '');
  const datePart = cleanSlugPart(date);

  if (!titlePart) return '';

  const parts = [orgPart, titlePart, datePart].filter(Boolean);
  return parts.join('-').slice(0, 64).replace(/-+$/g, '');
}
