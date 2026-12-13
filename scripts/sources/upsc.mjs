import * as cheerio from 'cheerio';
import { fetchHtml, isNoiseNotice } from './fetch-html.mjs';
import { parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'UPSC';

const UPSC_URLS = [
  'https://upsc.gov.in/advertisements/',
  'https://upsc.gov.in/examinations/active-exams',
];

export async function scrape(todayIst) {
  const basePortal = 'https://upsc.gov.in/';
  const items = [];
  const seenUrls = new Set();

  for (const portalUrl of UPSC_URLS) {
    try {
      const html = await fetchHtml(portalUrl);
      const $ = cheerio.load(html);

      $('table tr, .views-row, .view-content li').each((_, el) => {
        const anchor = $(el).find('a[href]').first();
        const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();
        const href = anchor.attr('href');
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

        const link = resolveUrl(href, portalUrl);
        if (seenUrls.has(link) || isNoiseNotice(rawTitle, link)) return;
        seenUrls.add(link);

        const fullText = $(el).text().replace(/\s+/g, ' ').trim();
        const parsedDate = parseDateCandidate(fullText);

        items.push({
          source: 'upsc',
          org: 'upsc',
          slugTitle: rawTitle,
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
    } catch (err) {
      console.warn(`[${name}] Sub-source ${portalUrl} failed: ${err.message}`);
    }
  }

  return items;
}
