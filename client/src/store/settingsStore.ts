import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Language } from '@jaryan-madar/shared';

interface SettingsState {
  language: Language;
  showMinimap: boolean;
  setLanguage: (lang: Language) => void;
  toggleMinimap: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: 'fa',
      showMinimap: true,
      setLanguage: (language) => set({ language }),
      toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
    }),
    {
      name: 'jaryan-madar-settings',
    }
  )
);
