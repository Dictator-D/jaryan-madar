import { useEffect } from 'react';
import { fa, type TranslationDict } from './fa.ts';
import { en } from './en.ts';
import { useSettingsStore } from '../store/settingsStore.ts';

export function useI18n(): {
  lang: 'fa' | 'en';
  dir: 'rtl' | 'ltr';
  isRtl: boolean;
  t: TranslationDict;
  toggleLanguage: () => void;
} {
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const isRtl = language === 'fa';

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.title = isRtl
      ? 'جریان مدار — پلتفرم خودکارسازی گردش‌کار'
      : 'Jaryan Madar — Workflow Automation Platform';
  }, [language, isRtl]);

  return {
    lang: language,
    dir: isRtl ? 'rtl' : 'ltr',
    isRtl,
    t: isRtl ? fa : en,
    toggleLanguage: () => setLanguage(isRtl ? 'en' : 'fa'),
  };
}
