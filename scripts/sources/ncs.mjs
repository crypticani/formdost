import * as cheerio from 'cheerio';
import { fetchHtml, isNoiseNotice } from './fetch-html.mjs';
import { inferCategory, parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'NCS';

export async function scrape(todayIst) {
  const portalUrl = 'https://ncs.gov.in/latest-update';
  const basePortal = 'https://ncs.gov.in/';
  const html = await fetchHtml(portalUrl);
  const $ = cheerio.load(html);
  const items = [];

  $('table tr').each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length === 0) return;

    const rawCols = cells
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();

    // Skip leading serial number column (cols[0]) when it is just digits/punctuation
    const cols = rawCols.length > 1 && /^\d+[\s.-]*$/.test(rawCols[0])
      ? rawCols.slice(1)
      : rawCols;

    const cleanCols = cols.filter((txt) => txt && !/^https?:\/\//i.test(txt));

    const anchor = $(row).find('a[href]').first();
    const anchorText = anchor.text().replace(/\s+/g, ' ').trim();
    const cleanAnchorText = /^https?:\/\//i.test(anchorText) ? '' : anchorText;

    const orgText = cleanCols[0] || 'NCS';
    const positionText = cleanCols[1] || cleanAnchorText || '';

    const link = resolveUrl(anchor.attr('href'), portalUrl);
    const fullTitle =
      positionText && !positionText.toLowerCase().includes(orgText.toLowerCase())
        ? `${orgText} — ${positionText}`
        : positionText || orgText;

    if (isNoiseNotice(fullTitle, link)) return;

    const rowText = $(row).text().replace(/\s+/g, ' ').trim();
    const parsedDate = parseDateCandidate(rowText);

    items.push({
      source: 'ncs',
      org: orgText,
      slugTitle: positionText || orgText,
      title: fullTitle,
      conducting_body: orgText !== 'NCS' ? orgText : 'National Career Service (NCS) / Central & PSU',
      category: inferCategory(fullTitle, 'PSU'),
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
