import * as cheerio from 'cheerio';
import { fetchHtml, isNoiseNotice } from './fetch-html.mjs';
import { parseDateCandidate, resolveUrl } from './lib.mjs';

export const name = 'India Post';

const RECRUITMENT_PATTERN = /recruit|engagement|gds|gramin dak sevak|notification|circular|schedule/i;

export async function scrape(todayIst) {
  const portalUrl = 'https://indiapostgdsonline.gov.in/';
  const html = await fetchHtml(portalUrl);
  const $ = cheerio.load(html);
  const items = [];

  $('table tr, marquee a, .notification-list li, a[href*=".pdf"]').each((_, el) => {
    const anchor = $(el).is('a') ? $(el) : $(el).find('a[href]').first();
    const rawTitle = (anchor.text() || $(el).text()).replace(/\s+/g, ' ').trim();
    if (!RECRUITMENT_PATTERN.test(rawTitle)) return;

    const href = anchor.attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    const link = resolveUrl(href, portalUrl);
    if (isNoiseNotice(rawTitle, link)) return;

    const fullText = $(el).text().replace(/\s+/g, ' ').trim();
    const parsedDate = parseDateCandidate(fullText);

    items.push({
      source: 'indiapost',
      org: 'indiapost',
      slugTitle: rawTitle,
      title: rawTitle,
      conducting_body: 'Department of Posts, Ministry of Communications',
      category: 'Post Office',
      state: 'All India',
      notificationDate: parsedDate ?? todayIst,
      applyEnd: 'TBA',
      pdfUrl: link.toLowerCase().includes('.pdf') ? link : portalUrl,
      applyUrl: link,
      portalUrl,
    });
  });

  return items;
}
