import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';

interface ExamRecord {
  id: string;
  title: string;
  conducting_body: string;
  category: string;
  state: string;
  status: 'active' | 'upcoming' | 'archived';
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

export const GET: APIRoute = () => {
  const examsDir = path.resolve(process.cwd(), 'data/exams');
  const exams = collectExamFiles(examsDir)
    .map((filePath) => JSON.parse(fs.readFileSync(filePath, 'utf-8')) as ExamRecord)
    .filter((exam) => exam.status === 'active' || exam.status === 'upcoming')
    .sort((a, b) => a.dates.apply_end.localeCompare(b.dates.apply_end))
    .map((exam) => ({
      id: exam.id,
      title: exam.title,
      conducting_body: exam.conducting_body,
      category: exam.category,
      state: exam.state,
      status: exam.status,
      dates: exam.dates,
      age_limit: exam.age_limit,
      links: exam.links,
    }));

  return new Response(JSON.stringify(exams), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
