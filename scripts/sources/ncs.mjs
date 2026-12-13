import * as cheerio from 'cheerio';
import { fetchPortalHtml, inferCategory, parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'NCS';

export async function scrape(todayIst) {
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
      source: 'ncs',
      title: rawTitle,
      conducting_body: 'National Career Service (NCS) / Central & PSU',
      category: inferCategory(rawTitle, 'PSU'),
      state: 'All India',
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().endsWith('.pdf') ? link : portalUrl,
      applyUrl: link,
      portalUrl: basePortal,
    });
  });

  return items;
}
