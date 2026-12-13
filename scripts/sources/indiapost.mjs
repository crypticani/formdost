import * as cheerio from 'cheerio';
import { fetchPortalHtml, parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'India Post';

const POST_SOURCES = [
  {
    source: 'indiapost-gds',
    url: 'https://indiapostgdsonline.gov.in/',
    portal: 'https://indiapostgdsonline.gov.in/',
  },
  {
    source: 'indiapost-dept',
    url: 'https://www.indiapost.gov.in/VAS/Pages/Content/Recruitments.aspx',
    portal: 'https://www.indiapost.gov.in/',
  },
];

export async function scrape(todayIst) {
  const items = [];

  for (const target of POST_SOURCES) {
    try {
      const html = await fetchPortalHtml(target.url);
      const $ = cheerio.load(html);

      $('table tr, .ms-listviewtable tr, marquee a, .notification-list li').each((_, el) => {
        const anchor = $(el).is('a') ? $(el) : $(el).find('a[href]').first();
        const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();
        if (!rawTitle || rawTitle.length < 10) return;

        const href = anchor.attr('href');
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

        const link = resolveUrl(href, target.url);
        const fullText = $(el).text().replace(/\s+/g, ' ').trim();
        const parsedDate = parseDateCandidate(fullText);

        items.push({
          source: target.source,
          title: rawTitle,
          conducting_body: 'Department of Posts, Ministry of Communications',
          category: 'Post Office',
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
