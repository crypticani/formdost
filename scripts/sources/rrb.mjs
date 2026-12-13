import * as cheerio from 'cheerio';
import { fetchPortalHtml, parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'RRB';

export async function scrape(todayIst) {
  const portalUrl = 'https://www.rrbcdg.gov.in/';
  const html = await fetchPortalHtml(portalUrl);
  const $ = cheerio.load(html);
  const items = [];

  $('table tr, .news-list li, .notice-board li, a[href*="CEN"]').each((_, el) => {
    const anchor = $(el).is('a') ? $(el) : $(el).find('a[href]').first();
    const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();
    if (!rawTitle || rawTitle.length < 10) return;

    const lower = rawTitle.toLowerCase();
    if (!lower.includes('cen') && !lower.includes('recruit') && !lower.includes('ntpc') && !lower.includes('alp')) {
      return;
    }

    const href = anchor.attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    const link = resolveUrl(href, portalUrl);
    const fullText = $(el).text().replace(/\s+/g, ' ').trim();
    const parsedDate = parseDateCandidate(fullText);

    items.push({
      source: 'rrb',
      title: rawTitle,
      conducting_body: 'Railway Recruitment Boards (RRB)',
      category: 'Railway',
      state: 'All India',
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().includes('.pdf') ? link : portalUrl,
      applyUrl: 'https://www.rrbapply.gov.in/',
      portalUrl,
    });
  });

  return items;
}
