import type { LangCode } from '../types/schema';

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670]/g;

/**
 * Workstream A4 Unicode normalization:
 * - Always normalize to Unicode NFC (fixes Tamil combining-vowel drift).
 * - For Turkish ("tr"), ALWAYS use locale-aware toLocaleLowerCase("tr-TR")
 *   so dotted İ -> i and dotless I -> ı before NFC.
 * - For Arabic ("ar"), strip Tashkeel harakat and normalize Alif variants for search.
 */
export function normalizeText(input: string, lang: LangCode): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  if (lang === 'tr') {
    return trimmed.toLocaleLowerCase('tr-TR').normalize('NFC');
  }

  if (lang === 'ar') {
    return trimmed
      .replace(ARABIC_DIACRITICS_REGEX, '')
      .replace(/[أإآ]/g, 'ا')
      .toLowerCase()
      .normalize('NFC');
  }

  if (lang === 'ta' || lang === 'si' || lang === 'ml' || lang === 'hi' || lang === 'zh') {
    return trimmed.normalize('NFC');
  }

  return trimmed.toLowerCase().normalize('NFC');
}

export function buildCardId(
  conceptId: string,
  targetLang: LangCode,
  recallMode: string
): string {
  return `card::${conceptId}::${targetLang}::${recallMode}`;
}

export function buildQuickCaptureCardId(uuid: string): string {
  return `qcard::${uuid}`;
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTomorrowLocalDateString(now: Date = new Date()): string {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return getLocalDateString(tomorrow);
}
