const USER_AGENT = 'FormDostBot/1.0 (+https://github.com/crypticani/formdost)';
export const FETCH_TIMEOUT_MS = 15000;

export function resolveUrl(href, baseUrl) {
  if (!href) return baseUrl;
  try {
    return new URL(href.trim(), baseUrl).toString();
  } catch {
    return baseUrl;
  }
}

export function parseDateCandidate(text) {
  if (!text) return null;
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) return isoMatch[0];

  const dmyMatch = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    const candidate = `${year}-${month}-${day}`;
    if (!Number.isNaN(Date.parse(candidate))) return candidate;
  }
  return null;
}

export function inferCategory(title, defaultCategory) {
  const lower = title.toLowerCase();
  if (lower.includes('upsc') || lower.includes('civil services')) return 'UPSC';
  if (lower.includes('ssc') || lower.includes('staff selection')) return 'SSC';
  if (lower.includes('railway') || lower.includes('rrb')) return 'Railway';
  if (
    lower.includes('bank') ||
    lower.includes('ibps') ||
    lower.includes('sbi') ||
    lower.includes('rbi')
  ) {
    return 'Banking';
  }
  if (
    lower.includes('army') ||
    lower.includes('navy') ||
    lower.includes('air force') ||
    lower.includes('nda') ||
    lower.includes('cds')
  ) {
    return 'Defence';
  }
  if (
    lower.includes('teacher') ||
    lower.includes('ctet') ||
    lower.includes('tet') ||
    lower.includes('teaching')
  ) {
    return 'Teaching';
  }
  if (lower.includes('gds') || lower.includes('india post') || lower.includes('postal')) {
    return 'Post Office';
  }
  if (lower.includes('secretariat') || lower.includes('parliament') || lower.includes('sabha')) {
    return 'Secretariat & Parliament';
  }
  if (lower.includes('gate') || lower.includes('engineering')) return 'Engineering & GATE';
  if (lower.includes('psc')) return 'State PSC';
  return defaultCategory;
}

export async function fetchPortalHtml(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  return await response.text();
}
