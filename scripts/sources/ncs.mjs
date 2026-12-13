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

    const cellTexts = cells
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get()
      .filter((txt) => txt && !/^https?:\/\//i.test(txt));

    const anchor = $(row).find('a[href]').first();
    const anchorText = anchor.text().replace(/\s+/g, ' ').trim();
    const cleanAnchorText = /^https?:\/\//i.test(anchorText) ? '' : anchorText;

    const orgText = cellTexts.length >= 2 ? cellTexts[0] : 'NCS';
    const postTitle =
      (cellTexts.length >= 2 ? cellTexts[1] : cleanAnchorText || cellTexts[0] || '').trim();

    if (!postTitle) return;

    const link = resolveUrl(anchor.attr('href'), portalUrl);
    if (isNoiseNotice(postTitle, link)) return;

    const rowText = $(row).text().replace(/\s+/g, ' ').trim();
    const parsedDate = parseDateCandidate(rowText);
    const fullTitle =
      orgText && orgText !== 'NCS' && !postTitle.toLowerCase().includes(orgText.toLowerCase())
        ? `${orgText} — ${postTitle}`
        : postTitle;

    items.push({
      source: 'ncs',
      org: orgText,
      slugTitle: postTitle,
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
