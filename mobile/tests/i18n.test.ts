import { t } from '@/i18n';
import { en } from '@/i18n/en';

describe('t()', () => {
  it('returns the English string for a key', () => {
    expect(t('app.name')).toBe('Muallim');
    expect(t('home.parent.title')).toBe('Parent home');
  });

  it('has a non-empty string for every key', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(t(key).trim()).not.toBe('');
    }
  });
});
