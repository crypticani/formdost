import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';

interface Exam {
  id: string;
  title: string;
  conducting_body: string;
  category: string;
  state: string;
  vacancies: number;
  qualification: string;
  age_limit: {
    min: number;
    max: number;
    cutoff_date: string;
  };
  dates: {
    notification: string;
    apply_start: string;
    apply_end: string;
    exam_date: string;
  };
  links: {
    official_notification_pdf: string;
    apply_online: string;
    official_portal: string;
  };
  status: 'active' | 'upcoming' | 'archived';
}

function collectExamFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === 'pending') continue;
      results.push(...collectExamFiles(path.join(dir, entry.name)));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.json') &&
      !entry.name.startsWith('.')
    ) {
      results.push(path.join(dir, entry.name));
    }
  }
  return results.sort();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toRfc822Date(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toUTCString();
  }
  return parsed.toUTCString();
}

export const GET: APIRoute = ({ site }) => {
  const siteUrl = (site?.toString() ?? 'https://formdost.crypticani.dev').replace(
    /\/$/,
    '',
  );
  const feedUrl = `${siteUrl}/rss.xml`;

  const examsDir = path.resolve(process.cwd(), 'data/exams');
  const exams: Exam[] = collectExamFiles(examsDir)
    .map((filePath) => JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Exam)
    .filter((exam) => exam.status === 'active' || exam.status === 'upcoming')
    .sort((a, b) => {
      const notifDiff = b.dates.notification.localeCompare(a.dates.notification);
      if (notifDiff !== 0) return notifDiff;
      return a.dates.apply_end.localeCompare(b.dates.apply_end);
    });

  const itemsXml = exams
    .map((exam) => {
      const statusLabel = exam.status === 'active' ? 'Active' : 'Upcoming';
      const title = `[${statusLabel}] ${exam.title} (${exam.vacancies.toLocaleString('en-IN')} vacancies)`;
      const description = [
        `Conducting Body: ${exam.conducting_body}`,
        `Category: ${exam.category} | State: ${exam.state}`,
        `Qualification: ${exam.qualification}`,
        `Age Limit: ${exam.age_limit.min}-${exam.age_limit.max} yrs (Cutoff: ${exam.age_limit.cutoff_date})`,
        `Apply Window: ${exam.dates.apply_start} to ${exam.dates.apply_end}`,
        `Official Notification: ${exam.links.official_notification_pdf}`,
      ].join(' | ');

      const itemLink = exam.links.apply_online || `${siteUrl}/`;
      const guid = `${siteUrl}/#${exam.id}`;

      return [
        '    <item>',
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(itemLink)}</link>`,
        `      <guid isPermaLink="false">${escapeXml(guid)}</guid>`,
        `      <pubDate>${escapeXml(toRfc822Date(exam.dates.notification))}</pubDate>`,
        `      <category>${escapeXml(exam.category)}</category>`,
        `      <description>${escapeXml(description)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>FormDost — Active &amp; Upcoming Govt Exams</title>',
    `    <link>${escapeXml(`${siteUrl}/`)}</link>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    '    <description>Official competitive exam notifications, eligibility, and application deadlines from FormDost.</description>',
    '    <language>en-IN</language>',
    `    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>`,
    itemsXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
