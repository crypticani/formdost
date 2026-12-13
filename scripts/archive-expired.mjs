import fs from 'node:fs';
import path from 'node:path';

const EXAMS_DIR = path.resolve(process.cwd(), 'data/exams');

function getTodayIstDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function archiveExpiredExams() {
  if (!fs.existsSync(EXAMS_DIR)) {
    console.error(`Error: Directory not found: ${EXAMS_DIR}`);
    process.exit(1);
  }

  const todayIst = getTodayIstDate();
  const files = fs
    .readdirSync(EXAMS_DIR)
    .filter((file) => file.endsWith('.json'))
    .sort();

  let updatedCount = 0;

  for (const file of files) {
    const filePath = path.join(EXAMS_DIR, file);
    const raw = fs.readFileSync(filePath, 'utf-8');
    const exam = JSON.parse(raw);

    const applyStart = exam?.dates?.apply_start;
    const applyEnd = exam?.dates?.apply_end;
    let nextStatus = exam.status;

    if (exam.status === 'upcoming' && applyStart && applyStart <= todayIst) {
      nextStatus = 'active';
    }

    if (nextStatus === 'active' && applyEnd && applyEnd < todayIst) {
      nextStatus = 'archived';
    }

    if (nextStatus !== exam.status) {
      const prevStatus = exam.status;
      exam.status = nextStatus;
      fs.writeFileSync(filePath, `${JSON.stringify(exam, null, 2)}\n`, 'utf-8');
      updatedCount += 1;
      console.log(`Updated ${file}: ${prevStatus} -> ${nextStatus} (IST date: ${todayIst})`);
    }
  }

  console.log(
    `Checked ${files.length} exam file(s) against IST date ${todayIst}. Updated ${updatedCount} file(s).`,
  );
}

archiveExpiredExams();
