import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Language } from '@jaryan-madar/shared';

interface SettingsState {
  language: Language;
  showMinimap: boolean;
  soundEnabled: boolean;
  setLanguage: (lang: Language) => void;
  toggleMinimap: () => void;
  toggleSound: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: 'fa',
      showMinimap: true,
      soundEnabled: true,
      setLanguage: (language) => set({ language }),
      toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
    }),
    {
      name: 'jaryan-madar-settings',
    }
  )
);
