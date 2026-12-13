import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const EXAMS_DIR = path.resolve(process.cwd(), 'data/exams');

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const dateString = z
  .string()
  .regex(dateRegex, 'Expected YYYY-MM-DD date format')
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid calendar date');

export const ExamSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, 'id must be lowercase alphanumeric with hyphens'),
  title: z.string().min(1),
  conducting_body: z.string().min(1),
  category: z.enum([
    'UPSC',
    'SSC',
    'Banking',
    'Railway',
    'Defence',
    'State PSC',
    'PSU',
    'Teaching',
  ]),
  state: z.string().min(1),
  vacancies: z.number().int().nonnegative(),
  qualification: z.string().min(1),
  age_limit: z
    .object({
      min: z.number().int().nonnegative(),
      max: z.number().int().positive(),
      cutoff_date: dateString,
    })
    .refine((data) => data.max >= data.min, {
      message: 'age_limit.max must be greater than or equal to age_limit.min',
    }),
  dates: z.object({
    notification: dateString,
    apply_start: dateString,
    apply_end: dateString,
    exam_date: z.union([dateString, z.literal('TBA')]),
  }),
  links: z.object({
    official_notification_pdf: z.string().url(),
    apply_online: z.string().url(),
    official_portal: z.string().url(),
  }),
  status: z.enum(['active', 'upcoming', 'archived']),
});

function validateExams() {
  if (!fs.existsSync(EXAMS_DIR)) {
    console.error(`Error: Directory not found: ${EXAMS_DIR}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(EXAMS_DIR)
    .filter((file) => file.endsWith('.json'))
    .sort();

  if (files.length === 0) {
    console.error(`Error: No .json files found in ${EXAMS_DIR}`);
    process.exit(1);
  }

  const seenIds = new Set();
  let hasErrors = false;

  for (const file of files) {
    const filePath = path.join(EXAMS_DIR, file);
    let raw;
    try {
      raw = fs.readFileSync(filePath, 'utf-8');
    } catch (err) {
      console.error(`✗ ${file}: Failed to read file (${err.message})`);
      hasErrors = true;
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      console.error(`✗ ${file}: Invalid JSON (${err.message})`);
      hasErrors = true;
      continue;
    }

    const result = ExamSchema.safeParse(parsed);
    if (!result.success) {
      console.error(`✗ ${file}: Schema validation failed:`);
      for (const issue of result.error.issues) {
        const fieldPath = issue.path.join('.') || '(root)';
        console.error(`  - ${fieldPath}: ${issue.message}`);
      }
      hasErrors = true;
      continue;
    }

    if (seenIds.has(result.data.id)) {
      console.error(`✗ ${file}: Duplicate exam id "${result.data.id}"`);
      hasErrors = true;
      continue;
    }
    seenIds.add(result.data.id);
    console.log(`✓ ${file} (${result.data.id})`);
  }

  if (hasErrors) {
    process.exit(1);
  }

  console.log(`\nValidated ${files.length} exam file(s) successfully.`);
}

validateExams();
