import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AIProviderType, Language } from '@jaryan-madar/shared';

export const DEFAULT_WORKER_URL = 'https://jaryan-madar-worker.hh09981960321.workers.dev';

interface SettingsState {
  language: Language;
  showMinimap: boolean;
  soundEnabled: boolean;
  workerUrl: string;
  aiProvider: AIProviderType;
  aiGeminiModel: string;
  aiCompatBaseUrl: string;
  aiCompatModel: string;
  setLanguage: (lang: Language) => void;
  toggleMinimap: () => void;
  toggleSound: () => void;
  setWorkerUrl: (url: string) => void;
  setAiPrefs: (patch: Partial<{
    aiProvider: AIProviderType;
    aiGeminiModel: string;
    aiCompatBaseUrl: string;
    aiCompatModel: string;
  }>) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: 'fa',
      showMinimap: true,
      soundEnabled: true,
      workerUrl: DEFAULT_WORKER_URL,
      aiProvider: 'gemini',
      aiGeminiModel: 'gemini-3.1-flash-lite',
      aiCompatBaseUrl: 'https://api.openai.com/v1',
      aiCompatModel: 'gpt-4o-mini',
      setLanguage: (language) => set({ language }),
      toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      setWorkerUrl: (workerUrl) => set({ workerUrl: workerUrl.trim().replace(/\/+$/, '') }),
      setAiPrefs: (patch) => set((s) => ({ ...s, ...patch })),
    }),
    {
      name: 'jaryan-madar-settings',
    }
  )
);
