import { t } from '@/i18n';

/** First name, for a friendlier message: "Aisha Khan" → "Aisha". */
function first(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** The class is open: tells the family to open the app. Never the class link itself. */
export function classOpenMessage(student: string, provider: string, until: string): string {
  return t('whatsapp.msg.classOpen', { name: first(student), provider, time: until });
}

/** A recorded lesson, for the parents. */
export function lessonMessage(
  student: string,
  lesson: { portion: string; date: string; outcome: string; rating?: string },
): string {
  return [
    t('whatsapp.msg.lesson', { name: first(student), date: lesson.date }),
    lesson.portion,
    lesson.rating ? `${lesson.outcome} · ${lesson.rating}` : lesson.outcome,
  ].join('\n');
}
