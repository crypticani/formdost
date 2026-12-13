import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { PendingExamSchema } from './validate.mjs';

const EXAMS_DIR = path.resolve(process.cwd(), 'data/exams');
const PENDING_DIR = path.resolve(EXAMS_DIR, 'pending');
const USER_AGENT = 'FormDostBot/1.0 (+https://github.com/crypticani/formdost)';
const FETCH_TIMEOUT_MS = 15000;

function getTodayIstDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
}

function resolveUrl(href, baseUrl) {
  if (!href) return baseUrl;
  try {
    return new URL(href.trim(), baseUrl).toString();
  } catch {
    return baseUrl;
  }
}

function parseDateCandidate(text) {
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

function inferCategory(title, defaultCategory) {
  const lower = title.toLowerCase();
  if (lower.includes('upsc') || lower.includes('civil services')) return 'UPSC';
  if (lower.includes('ssc') || lower.includes('staff selection')) return 'SSC';
  if (lower.includes('railway') || lower.includes('rrb')) return 'Railway';
  if (lower.includes('bank') || lower.includes('ibps') || lower.includes('sbi') || lower.includes('rbi')) {
    return 'Banking';
  }
  if (lower.includes('army') || lower.includes('navy') || lower.includes('air force') || lower.includes('nda') || lower.includes('cds')) {
    return 'Defence';
  }
  if (lower.includes('teacher') || lower.includes('ctet') || lower.includes('tet') || lower.includes('teaching')) {
    return 'Teaching';
  }
  if (lower.includes('psc')) return 'State PSC';
  return defaultCategory;
}

async function fetchPortalHtml(url) {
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

function collectExistingSlugs() {
  const slugs = new Set();
  for (const dir of [EXAMS_DIR, PENDING_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.json')) {
        slugs.add(file.replace(/\.json$/, ''));
      }
    }
  }
  return slugs;
}

async function scrapeNcs(todayIst) {
  const portalUrl = 'https://ncs.gov.in/latest-update';
  const basePortal = 'https://ncs.gov.in/';
  const html = await fetchPortalHtml(portalUrl);
  const $ = cheerio.load(html);
  const items = [];

  $('table tr').each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length === 0) return;

    const anchor = $(row).find('a[href]').first();
    const rawTitle = (anchor.text() || cells.first().text()).replace(/\s+/g, ' ').trim();
    if (!rawTitle || rawTitle.length < 8) return;

    const rowText = $(row).text().replace(/\s+/g, ' ').trim();
    const link = resolveUrl(anchor.attr('href'), portalUrl);
    const parsedDate = parseDateCandidate(rowText);

    items.push({
      title: rawTitle,
      conducting_body: 'National Career Service (NCS) / Central & PSU',
      category: inferCategory(rawTitle, 'PSU'),
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().endsWith('.pdf') ? link : portalUrl,
      applyUrl: link,
      portalUrl: basePortal,
    });
  });

  return items;
}

async function scrapeUpsc(todayIst) {
  const portalUrl = 'https://upsc.gov.in/advertisements/';
  const basePortal = 'https://upsc.gov.in/';
  const html = await fetchPortalHtml(portalUrl);
  const $ = cheerio.load(html);
  const items = [];

  const containers = $('table tr, .views-row, .view-content li');
  containers.each((_, el) => {
    const anchor = $(el).find('a[href]').first();
    const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();
    if (!rawTitle || rawTitle.length < 10) return;

    const href = anchor.attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    const link = resolveUrl(href, portalUrl);
    const fullText = $(el).text().replace(/\s+/g, ' ').trim();
    const parsedDate = parseDateCandidate(fullText);

    items.push({
      title: rawTitle,
      conducting_body: 'Union Public Service Commission (UPSC)',
      category: 'UPSC',
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().includes('.pdf') ? link : portalUrl,
      applyUrl: link,
      portalUrl: basePortal,
    });
  });

  return items;
}

async function syncPortals() {
  fs.mkdirSync(PENDING_DIR, { recursive: true });
  const todayIst = getTodayIstDate();
  const existingSlugs = collectExistingSlugs();

  const portals = [
    { name: 'NCS', fn: () => scrapeNcs(todayIst) },
    { name: 'UPSC', fn: () => scrapeUpsc(todayIst) },
  ];

  let addedCount = 0;

  for (const portal of portals) {
    let entries = [];
    try {
      entries = await portal.fn();
      console.log(`[${portal.name}] Fetched ${entries.length} candidate notice(s).`);
    } catch (err) {
      console.warn(`[${portal.name}] Skipped due to fetch/parse error: ${err.message}`);
      continue;
    }

    for (const entry of entries) {
      const slug = slugify(entry.title);
      if (!slug || existingSlugs.has(slug)) {
        continue;
      }

      const candidate = {
        id: slug,
        title: entry.title,
        conducting_body: entry.conducting_body,
        category: entry.category,
        state: 'All India',
        vacancies: 0,
        qualification: 'As per official notification',
        age_limit: {
          min: 18,
          max: 35,
          cutoff_date: todayIst,
        },
        dates: {
          notification: entry.notificationDate,
          apply_start: entry.notificationDate,
          apply_end: entry.applyEnd,
          exam_date: 'TBA',
        },
        links: {
          official_notification_pdf: entry.pdfUrl,
          apply_online: entry.applyUrl,
          official_portal: entry.portalUrl,
        },
        status: 'active',
      };

      const parsed = PendingExamSchema.safeParse(candidate);
      if (!parsed.success) {
        console.warn(`[${portal.name}] Skipping invalid notice "${slug}"`);
        continue;
      }

      const outPath = path.join(PENDING_DIR, `${slug}.json`);
      fs.writeFileSync(outPath, `${JSON.stringify(parsed.data, null, 2)}\n`, 'utf-8');
      existingSlugs.add(slug);
      addedCount += 1;
      console.log(`[${portal.name}] Saved pending/${slug}.json`);
    }
  }

  console.log(`Portal sync complete. Added ${addedCount} new pending notice(s).`);
}

syncPortals();
