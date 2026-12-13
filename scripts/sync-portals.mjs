import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PendingExamSchema } from './validate.mjs';
import { isNoiseNotice, slugifyTitle } from './sources/fetch-html.mjs';
import * as bpscSource from './sources/bpsc.mjs';
import * as indiapostSource from './sources/indiapost.mjs';
import * as ncsSource from './sources/ncs.mjs';
import * as rrbSource from './sources/rrb.mjs';
import * as teachingSource from './sources/teaching.mjs';
import * as upscSource from './sources/upsc.mjs';

const EXAMS_DIR = path.resolve(process.cwd(), 'data/exams');
const PENDING_DIR = path.resolve(EXAMS_DIR, 'pending');
const SYNC_HISTORY_PATH = path.resolve(EXAMS_DIR, '.sync-history.json');

const SOURCES = [
  ncsSource,
  upscSource,
  rrbSource,
  teachingSource,
  indiapostSource,
  bpscSource,
];

function getTodayIstDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function hashNotice(source, title, pdfUrl) {
  return crypto
    .createHash('sha256')
    .update(`${source}|${title}|${pdfUrl}`)
    .digest('hex');
}

function collectExistingSlugs(dirPath = EXAMS_DIR) {
  const slugs = new Set();
  if (!fs.existsSync(dirPath)) return slugs;

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      for (const subSlug of collectExistingSlugs(path.join(dirPath, entry.name))) {
        slugs.add(subSlug);
      }
    } else if (entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('.')) {
      slugs.add(entry.name.replace(/\.json$/, ''));
    }
  }
  return slugs;
}

function loadSyncHistory() {
  if (!fs.existsSync(SYNC_HISTORY_PATH)) {
    return { hashes: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(SYNC_HISTORY_PATH, 'utf-8'));
    if (parsed && typeof parsed.hashes === 'object' && parsed.hashes !== null) {
      return parsed;
    }
  } catch {
    // Recreate malformed history manifest cleanly
  }
  return { hashes: {} };
}

function saveSyncHistory(history) {
  fs.writeFileSync(SYNC_HISTORY_PATH, `${JSON.stringify(history, null, 2)}\n`, 'utf-8');
}

function writeGithubOutput(portalResults, totalAdded) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;

  const lines = portalResults.map(
    (r) => `- **${r.name}**: ${r.status === 'error' ? `skipped (${r.error})` : `${r.added} new item(s) (${r.fetched} fetched)`}`,
  );
  const summary = lines.join('\n');

  fs.appendFileSync(
    outputPath,
    `added_count=${totalAdded}\nportal_summary<<EOF\n${summary}\nEOF\n`,
    'utf-8',
  );
}

async function syncPortals() {
  fs.mkdirSync(PENDING_DIR, { recursive: true });
  const todayIst = getTodayIstDate();
  const existingSlugs = collectExistingSlugs();
  const history = loadSyncHistory();

  let addedCount = 0;
  const portalResults = [];

  for (const adapter of SOURCES) {
    let entries = [];
    try {
      entries = await adapter.scrape(todayIst);
      console.log(`[${adapter.name}] Fetched ${entries.length} candidate notice(s).`);
    } catch (err) {
      console.warn(`[${adapter.name}] Skipped due to fetch/parse error: ${err.message}`);
      portalResults.push({ name: adapter.name, status: 'error', error: err.message, fetched: 0, added: 0 });
      continue;
    }

    let portalAdded = 0;

    for (const entry of entries) {
      if (isNoiseNotice(entry.title, entry.pdfUrl)) {
        continue;
      }

      const itemHash = hashNotice(entry.source, entry.title, entry.pdfUrl);
      if (history.hashes[itemHash]) {
        continue;
      }

      const slug = slugifyTitle(
        entry.org || entry.source,
        entry.slugTitle || entry.title,
        entry.notificationDate,
      );
      if (!slug || existingSlugs.has(slug)) {
        continue;
      }

      const candidate = {
        id: slug,
        title: entry.title,
        conducting_body: entry.conducting_body,
        category: entry.category,
        state: entry.state || 'All India',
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
        console.warn(`[${adapter.name}] Skipping invalid notice "${slug}"`);
        continue;
      }

      const outPath = path.join(PENDING_DIR, `${slug}.json`);
      fs.writeFileSync(outPath, `${JSON.stringify(parsed.data, null, 2)}\n`, 'utf-8');
      existingSlugs.add(slug);
      history.hashes[itemHash] = {
        source: entry.source,
        title: entry.title,
        pdf_url: entry.pdfUrl,
        synced_at: todayIst,
      };
      addedCount += 1;
      portalAdded += 1;
      console.log(`[${adapter.name}] Saved pending/${slug}.json`);
    }

    portalResults.push({
      name: adapter.name,
      status: 'ok',
      fetched: entries.length,
      added: portalAdded,
    });
  }

  if (addedCount > 0) {
    saveSyncHistory(history);
  }
  writeGithubOutput(portalResults, addedCount);

  console.log(`Portal sync complete. Added ${addedCount} new pending notice(s).`);
}

syncPortals();
