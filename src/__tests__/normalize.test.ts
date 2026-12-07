import { describe, expect, it } from 'vitest';
import { normalizeText } from '../utils/normalize';

describe('Unicode NFC & Turkish İ/ı Normalization', () => {
  it('folds Turkish dotted İ -> i and dotless I -> ı cleanly', () => {
    expect(normalizeText('İSTANBUL', 'tr')).toBe('istanbul');
    expect(normalizeText('ISINMAK', 'tr')).toBe('ısınmak');
    expect(normalizeText('IŞIK', 'tr')).toBe('ışık');
    expect(normalizeText('İNCELİK', 'tr')).toBe('incelik');
  });

  it('normalizes Tamil combining characters to canonical NFC', () => {
    // Decomposed Tamil vowel sign (NFD) vs precomposed (NFC)
    const nfd = 'கொ'.normalize('NFD');
    const nfc = 'கொ'.normalize('NFC');
    expect(normalizeText(nfd, 'ta')).toBe(nfc);
    expect(normalizeText('நுட்பம்', 'ta')).toBe('நுட்பம்'.normalize('NFC'));
  });

  it('strips Arabic diacritics and normalizes Alif variants for search', () => {
    expect(normalizeText('أَحْمَد', 'ar')).toBe('احمد');
    expect(normalizeText('إِسْلام', 'ar')).toBe('اسلام');
  });
});
