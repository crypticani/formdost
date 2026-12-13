import * as cheerio from 'cheerio';
import { fetchHtml, isNoiseNotice } from './fetch-html.mjs';
import { parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'Teaching (KVS & NVS)';

const TEACHING_SOURCES = [
  {
    source: 'kvs',
    url: 'https://kvsangathan.nic.in/announcement',
    portal: 'https://kvsangathan.nic.in/',
    body: 'Kendriya Vidyalaya Sangathan (KVS)',
  },
  {
    source: 'nvs',
    url: 'https://navodaya.gov.in/nvs/en/Recruitment/Notification-Vacancies/',
    portal: 'https://navodaya.gov.in/',
    body: 'Navodaya Vidyalaya Samiti (NVS)',
  },
];

export async function scrape(todayIst) {
  const items = [];

  for (const target of TEACHING_SOURCES) {
    try {
      const html = await fetchHtml(target.url);
      const $ = cheerio.load(html);

      $('table tr, .views-row, .view-content li, .announcement-list li').each((_, el) => {
        const anchor = $(el).find('a[href]').first();
        const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();
        const href = anchor.attr('href');
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

        const link = resolveUrl(href, target.url);
        if (isNoiseNotice(rawTitle, link)) return;

        const fullText = $(el).text().replace(/\s+/g, ' ').trim();
        const parsedDate = parseDateCandidate(fullText);

        items.push({
          source: target.source,
          org: target.source,
          slugTitle: rawTitle,
          title: rawTitle,
          conducting_body: target.body,
          category: 'Teaching',
          state: 'All India',
          notificationDate: parsedDate ?? todayIst,
          applyEnd: 'TBA',
          pdfUrl: link.toLowerCase().includes('.pdf') ? link : target.url,
          applyUrl: link,
          portalUrl: target.portal,
        });
      });
    } catch (err) {
      console.warn(`[${name}:${target.source}] Sub-source failed: ${err.message}`);
    }
  }

  return items;
}
