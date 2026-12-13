/**
 * State PSC Table Scraper Template (BPSC — Bihar Public Service Commission)
 *
 * Contributors: copy this ~30-line adapter to add UPPSC, RPSC, MPPSC, MPSC, etc.
 * 1. Export `name` (displayed in sync logs and PR summaries).
 * 2. Export `scrape(todayIst)` returning items with `source`, `title`, `conducting_body`,
 *    `category`, `state`, `notificationDate`, `applyEnd`, `pdfUrl`, `applyUrl`, `portalUrl`.
 * 3. Register the adapter in `scripts/sync-portals.mjs`.
 */
import * as cheerio from 'cheerio';
import { fetchHtml, isNoiseNotice } from './fetch-html.mjs';
import { parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'BPSC';

export async function scrape(todayIst) {
  const portalUrl = 'https://www.bpsc.bih.nic.in/';
  const html = await fetchHtml(portalUrl, 20000);
  const $ = cheerio.load(html);
  const items = [];

  $('table tr').each((_, row) => {
    const anchor = $(row).find('a[href]').first();
    const rawTitle = anchor.text().replace(/\s+/g, ' ').trim();
    const href = anchor.attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    const link = resolveUrl(href, portalUrl);
    if (isNoiseNotice(rawTitle, link)) return;

    const parsedDate = parseDateCandidate($(row).text());

    items.push({
      source: 'bpsc',
      org: 'bpsc',
      slugTitle: rawTitle,
      title: rawTitle,
      conducting_body: 'Bihar Public Service Commission (BPSC)',
      category: 'State PSC',
      state: 'Bihar',
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().includes('.pdf') ? link : portalUrl,
      applyUrl: 'https://onlinebpsc.bihar.gov.in/',
      portalUrl,
    });
  });

  return items;
}
