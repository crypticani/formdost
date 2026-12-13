import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const EXAMS_DIR = path.resolve(process.cwd(), 'data/exams');
const PENDING_DIR = path.resolve(EXAMS_DIR, 'pending');

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const dateString = z
  .string()
  .regex(dateRegex, 'Expected YYYY-MM-DD date format')
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid calendar date');

const ageLimitSchema = z
  .object({
    min: z.number().int().nonnegative(),
    max: z.number().int().positive(),
    cutoff_date: dateString,
  })
  .refine((data) => data.max >= data.min, {
    message: 'age_limit.max must be greater than or equal to age_limit.min',
  });

const linksSchema = z.object({
  official_notification_pdf: z.string().url(),
  apply_online: z.string().url(),
  official_portal: z.string().url(),
});

const categoryEnum = z.enum([
  'UPSC',
  'SSC',
  'Banking',
  'Railway',
  'Defence',
  'Teaching',
  'Engineering & GATE',
  'Post Office',
  'Secretariat & Parliament',
  'State PSC',
  'PSU',
]);

export const ExamSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, 'id must be lowercase alphanumeric with hyphens'),
  title: z.string().min(1),
  conducting_body: z.string().min(1),
  category: categoryEnum,
  state: z.string().min(1),
  vacancies: z.number().int().nonnegative(),
  qualification: z.string().min(1),
  age_limit: ageLimitSchema,
  dates: z.object({
    notification: dateString,
    apply_start: dateString,
    apply_end: dateString,
    exam_date: z.union([dateString, z.literal('TBA')]),
  }),
  links: linksSchema,
  tags: z.array(z.string()).optional(),
  status: z.enum(['active', 'upcoming', 'archived']),
});

export const PendingExamSchema = ExamSchema.extend({
  dates: z.object({
    notification: dateString,
    apply_start: dateString,
    apply_end: z.union([dateString, z.literal('TBA')]),
    exam_date: z.union([dateString, z.literal('TBA')]),
  }),
});

function collectJsonFiles(dirPath, excludeDirNames = new Set()) {
  const results = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (excludeDirNames.has(entry.name)) continue;
      results.push(...collectJsonFiles(path.join(dirPath, entry.name), excludeDirNames));
    } else if (entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('.')) {
      results.push(path.join(dirPath, entry.name));
    }
  }
  return results.sort();
}

function validateDirectory(dirPath, schema, labelPrefix, seenIds, excludeDirNames = new Set()) {
  const files = collectJsonFiles(dirPath, excludeDirNames);

  let hasErrors = false;

  for (const filePath of files) {
    const relPath = path.relative(dirPath, filePath);
    const displayName = labelPrefix ? `${labelPrefix}/${relPath}` : relPath;

    let raw;
    try {
      raw = fs.readFileSync(filePath, 'utf-8');
    } catch (err) {
      console.error(`✗ ${displayName}: Failed to read file (${err.message})`);
      hasErrors = true;
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      console.error(`✗ ${displayName}: Invalid JSON (${err.message})`);
      hasErrors = true;
      continue;
    }

    const result = schema.safeParse(parsed);
    if (!result.success) {
      console.error(`✗ ${displayName}: Schema validation failed:`);
      for (const issue of result.error.issues) {
        const fieldPath = issue.path.join('.') || '(root)';
        console.error(`  - ${fieldPath}: ${issue.message}`);
      }
      hasErrors = true;
      continue;
    }

    if (seenIds.has(result.data.id)) {
      console.error(`✗ ${displayName}: Duplicate exam id "${result.data.id}"`);
      hasErrors = true;
      continue;
    }
    seenIds.add(result.data.id);
    console.log(`✓ ${displayName} (${result.data.id})`);
  }

  return { count: files.length, hasErrors };
}

function validateExams() {
  if (!fs.existsSync(EXAMS_DIR)) {
    console.error(`Error: Directory not found: ${EXAMS_DIR}`);
    process.exit(1);
  }

  const seenIds = new Set();
  const mainResult = validateDirectory(EXAMS_DIR, ExamSchema, '', seenIds, new Set(['pending']));

  if (mainResult.count === 0) {
    console.error(`Error: No .json files found in ${EXAMS_DIR}`);
    process.exit(1);
  }

  let totalCount = mainResult.count;
  let hasErrors = mainResult.hasErrors;

  if (fs.existsSync(PENDING_DIR)) {
    const pendingResult = validateDirectory(
      PENDING_DIR,
      PendingExamSchema,
      'pending',
      seenIds,
    );
    totalCount += pendingResult.count;
    hasErrors = hasErrors || pendingResult.hasErrors;
  }

  if (hasErrors) {
    process.exit(1);
  }

  console.log(`\nValidated ${totalCount} exam file(s) successfully.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  validateExams();
}
