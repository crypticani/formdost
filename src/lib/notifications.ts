export interface ExamIndexItem {
  id: string;
  title: string;
  conducting_body: string;
  category: string;
  state: string;
  status: 'active' | 'upcoming' | 'archived';
  dates: {
    notification: string;
    apply_start: string;
    apply_end: string;
    exam_date: string;
  };
  age_limit: {
    min: number;
    max: number;
    cutoff_date: string;
  };
  links: {
    official_notification_pdf: string;
    apply_online: string;
    official_portal: string;
  };
}

export interface AlertPrefs {
  enabled: boolean;
  categories: string[];
  state: string;
  deadlineDays: number[];
  onlySavedExams: boolean;
}

export interface AlertItem {
  tag: string;
  type: 'new_exam' | 'deadline';
  examId: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  exam: ExamIndexItem;
  daysLeft?: number;
}

export const ALERT_PREFS_KEY = 'formdost_alert_prefs';
export const SEEN_EXAMS_KEY = 'formdost_seen_exam_ids';
export const UNREAD_ALERTS_KEY = 'formdost_unread_alerts';
export const SAVED_EXAMS_KEY = 'formdost_saved_exams';
export const ALERTS_UPDATED_EVENT = 'formdost:alerts-updated';

export const DEFAULT_ALERT_PREFS: AlertPrefs = {
  enabled: true,
  categories: ['All'],
  state: 'All India',
  deadlineDays: [7, 3, 1],
  onlySavedExams: false,
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function loadAlertPrefs(): AlertPrefs {
  const parsed = safeReadJson<Partial<AlertPrefs>>(ALERT_PREFS_KEY, {});
  return {
    enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_ALERT_PREFS.enabled,
    categories:
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories.filter((c): c is string => typeof c === 'string')
        : [...DEFAULT_ALERT_PREFS.categories],
    state: typeof parsed.state === 'string' && parsed.state ? parsed.state : DEFAULT_ALERT_PREFS.state,
    deadlineDays: Array.isArray(parsed.deadlineDays)
      ? parsed.deadlineDays.filter((d): d is number => typeof d === 'number')
      : [...DEFAULT_ALERT_PREFS.deadlineDays],
    onlySavedExams:
      typeof parsed.onlySavedExams === 'boolean'
        ? parsed.onlySavedExams
        : DEFAULT_ALERT_PREFS.onlySavedExams,
  };
}

export function saveAlertPrefs(prefs: AlertPrefs): void {
  safeWriteJson(ALERT_PREFS_KEY, prefs);
}

export function loadAlerts(): AlertItem[] {
  const items = safeReadJson<AlertItem[]>(UNREAD_ALERTS_KEY, []);
  return Array.isArray(items) ? items : [];
}

export function getUnreadCount(): number {
  return loadAlerts().filter((item) => !item.read).length;
}

export function markAllAlertsRead(): void {
  const updated = loadAlerts().map((item) => ({ ...item, read: true }));
  safeWriteJson(UNREAD_ALERTS_KEY, updated);
  window.dispatchEvent(new CustomEvent(ALERTS_UPDATED_EVENT));
}

function getDaysRemaining(isoDate: string): number {
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return Number.POSITIVE_INFINITY;
  const targetUtc = Date.UTC(year, month - 1, day);
  return Math.ceil((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

function matchesPrefs(exam: ExamIndexItem, prefs: AlertPrefs, savedIds: Set<string>): boolean {
  if (prefs.onlySavedExams && !savedIds.has(exam.id)) {
    return false;
  }

  const allCats = prefs.categories.includes('All') || prefs.categories.length === 0;
  if (!allCats && !prefs.categories.includes(exam.category)) {
    return false;
  }

  if (prefs.state !== 'All India' && exam.state !== 'All India' && exam.state !== prefs.state) {
    return false;
  }

  return true;
}

async function fetchExamsIndex(baseUrl = ''): Promise<ExamIndexItem[]> {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const indexUrl = `${cleanBase}/exams-index.json`;

  try {
    const res = await fetch(indexUrl, { cache: 'no-cache' });
    if (res.ok) {
      return (await res.json()) as ExamIndexItem[];
    }
  } catch {
    // Fall back to Cache API when offline
  }

  if ('caches' in window) {
    const cached = await caches.match(indexUrl);
    if (cached) {
      return (await cached.json()) as ExamIndexItem[];
    }
  }

  return [];
}

/**
 * Check `/exams-index.json` against user preferences, record unread alerts
 * in localStorage, and fire deduplicated browser notifications if granted.
 */
export async function checkAndTriggerAlerts(baseUrl = ''): Promise<AlertItem[]> {
  const prefs = loadAlertPrefs();
  const exams = await fetchExamsIndex(baseUrl);
  if (exams.length === 0) {
    return loadAlerts();
  }

  const savedList = safeReadJson<string[]>(SAVED_EXAMS_KEY, []);
  const savedIds = new Set(Array.isArray(savedList) ? savedList : []);

  const rawSeen = localStorage.getItem(SEEN_EXAMS_KEY);
  const isFirstRun = rawSeen === null;
  const seenIds = new Set<string>(
    rawSeen ? safeReadJson<string[]>(SEEN_EXAMS_KEY, []) : [],
  );

  const existingAlerts = loadAlerts();
  const existingByTag = new Map(existingAlerts.map((item) => [item.tag, item]));
  const newlyCreated: AlertItem[] = [];

  for (const exam of exams) {
    const isMatch = matchesPrefs(exam, prefs, savedIds);

    // 1. New exam detection (skip flooding on very first visit)
    if (!isFirstRun && !seenIds.has(exam.id) && isMatch) {
      const tag = `new-${exam.id}`;
      if (!existingByTag.has(tag)) {
        const alert: AlertItem = {
          tag,
          type: 'new_exam',
          examId: exam.id,
          title: `New Exam: ${exam.title}`,
          body: `${exam.conducting_body} · Apply by ${exam.dates.apply_end}`,
          createdAt: new Date().toISOString(),
          read: false,
          exam,
        };
        existingByTag.set(tag, alert);
        newlyCreated.push(alert);
      }
    }
    seenIds.add(exam.id);

    // 2. Approaching deadline detection
    if (isMatch && prefs.deadlineDays.length > 0 && exam.status === 'active') {
      const daysLeft = getDaysRemaining(exam.dates.apply_end);
      const maxThreshold = Math.max(...prefs.deadlineDays);
      if (daysLeft >= 0 && daysLeft <= maxThreshold) {
        const matchedThreshold = [...prefs.deadlineDays]
          .sort((a, b) => a - b)
          .find((d) => daysLeft <= d);
        if (matchedThreshold !== undefined) {
          const tag = `deadline-${exam.id}-${matchedThreshold}d`;
          if (!existingByTag.has(tag)) {
            const whenText =
              daysLeft === 0
                ? 'Closes today'
                : daysLeft === 1
                  ? '1 day left'
                  : `${daysLeft} days left`;
            const alert: AlertItem = {
              tag,
              type: 'deadline',
              examId: exam.id,
              title: `Deadline (${whenText}): ${exam.title}`,
              body: `Last date to apply is ${exam.dates.apply_end}.`,
              createdAt: new Date().toISOString(),
              read: false,
              exam,
              daysLeft,
            };
            existingByTag.set(tag, alert);
            newlyCreated.push(alert);
          }
        }
      }
    }
  }

  safeWriteJson(SEEN_EXAMS_KEY, Array.from(seenIds));

  // Keep most recent 50 alerts sorted newest first
  const mergedAlerts = Array.from(existingByTag.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);

  safeWriteJson(UNREAD_ALERTS_KEY, mergedAlerts);
  window.dispatchEvent(new CustomEvent(ALERTS_UPDATED_EVENT));

  if (
    prefs.enabled &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  ) {
    for (const alert of newlyCreated.slice(0, 5)) {
      try {
        new Notification(alert.title, {
          body: alert.body,
          tag: alert.tag,
        });
      } catch {
        // Ignore environments where Notification constructor is restricted
      }
    }
  }

  return mergedAlerts;
}

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function nextDayIcsDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = next.getUTCFullYear();
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(next.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

export function downloadExamIcs(exam: ExamIndexItem): void {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  const examUrl = exam.links.apply_online || exam.links.official_notification_pdf || '';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FormDost//Exam Alerts//EN',
    'CALSCALE:GREGORIAN',
  ];

  if (/^\d{4}-\d{2}-\d{2}$/.test(exam.dates.apply_end)) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${exam.id}-deadline@formdost`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(exam.dates.apply_end)}`,
      `DTEND;VALUE=DATE:${nextDayIcsDate(exam.dates.apply_end)}`,
      `SUMMARY:${escapeIcsText(`Last Date: ${exam.title}`)}`,
      `DESCRIPTION:${escapeIcsText(`Conducting Body: ${exam.conducting_body}${examUrl ? `\nApply: ${examUrl}` : ''}`)}`,
      ...(examUrl ? [`URL:${examUrl}`] : []),
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${exam.id}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
