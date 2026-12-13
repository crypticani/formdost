import * as cheerio from 'cheerio';
import { fetchPortalHtml, parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'UPSC';

export async function scrape(todayIst) {
  const portalUrl = 'https://upsc.gov.in/advertisements/';
  const basePortal = 'https://upsc.gov.in/';
  const html = await fetchPortalHtml(portalUrl);
  const $ = cheerio.load(html);
  const items = [];

  $('table tr, .views-row, .view-content li').each((_, el) => {
    const anchor = $(el).find('a[href]').first();
    const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();
    if (!rawTitle || rawTitle.length < 10) return;

    const href = anchor.attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    const link = resolveUrl(href, portalUrl);
    const fullText = $(el).text().replace(/\s+/g, ' ').trim();
    const parsedDate = parseDateCandidate(fullText);

    items.push({
      source: 'upsc',
      title: rawTitle,
      conducting_body: 'Union Public Service Commission (UPSC)',
      category: 'UPSC',
      state: 'All India',
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().includes('.pdf') ? link : portalUrl,
      applyUrl: link,
      portalUrl: basePortal,
    });
  });

  return items;
}
