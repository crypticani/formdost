import * as cheerio from 'cheerio';
import { fetchHtml, isNoiseNotice } from './fetch-html.mjs';
import { parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'RRB';

const RRB_PORTALS = [
  'https://www.rrbcdg.gov.in/',
  'https://www.rrbmumbai.gov.in/',
];

export async function scrape(todayIst) {
  let html = '';
  let activePortal = RRB_PORTALS[0];

  for (const portalUrl of RRB_PORTALS) {
    try {
      html = await fetchHtml(portalUrl, 20000);
      activePortal = portalUrl;
      break;
    } catch (err) {
      console.warn(`[${name}] ${portalUrl} unreachable: ${err.message}`);
    }
  }

  if (!html) {
    throw new Error('All RRB portal mirrors unreachable');
  }

  const $ = cheerio.load(html);
  const items = [];

  $('table tr, .news-list li, .notice-board li, a[href*="CEN"]').each((_, el) => {
    const anchor = $(el).is('a') ? $(el) : $(el).find('a[href]').first();
    const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();

    const lower = rawTitle.toLowerCase();
    if (!lower.includes('cen') && !lower.includes('recruit') && !lower.includes('ntpc') && !lower.includes('alp')) {
      return;
    }

    const href = anchor.attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    const link = resolveUrl(href, activePortal);
    if (isNoiseNotice(rawTitle, link)) return;

    const fullText = $(el).text().replace(/\s+/g, ' ').trim();
    const parsedDate = parseDateCandidate(fullText);

    items.push({
      source: 'rrb',
      org: 'rrb',
      slugTitle: rawTitle,
      title: rawTitle,
      conducting_body: 'Railway Recruitment Boards (RRB)',
      category: 'Railway',
      state: 'All India',
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().includes('.pdf') ? link : activePortal,
      applyUrl: 'https://www.rrbapply.gov.in/',
      portalUrl: activePortal,
    });
  });

  return items;
}
