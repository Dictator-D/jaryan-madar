import { useEffect } from 'react';
import { api } from './api/client.ts';
import { useCanvasStore } from './store/canvasStore.ts';
import { useUIStore } from './store/uiStore.ts';
import { useI18n } from './i18n/index.ts';
import { unlockAudio } from './utils/sound.ts';
import { AppShell } from './components/layout/AppShell.tsx';
import { OverviewDashboard } from './pages/OverviewDashboard.tsx';
import { WorkflowsListPage } from './pages/WorkflowsListPage.tsx';
import { CanvasEditorPage } from './pages/CanvasEditorPage.tsx';
import { CredentialsVaultPage } from './pages/CredentialsVaultPage.tsx';
import { ExecutionHistoryPage } from './pages/ExecutionHistoryPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

export function App() {
  useI18n();
  const page = useUIStore((s) => s.page);
  const setCatalog = useCanvasStore((s) => s.setCatalog);
  const setCredentials = useCanvasStore((s) => s.setCredentials);

  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const [nodesRes, credsRes] = await Promise.all([api.getNodes(), api.listCredentials()]);
        setCatalog(nodesRes.nodes);
        setCredentials(credsRes.credentials);
      } catch {
        // Backend starting up or offline
      }
    })();
  }, [setCatalog, setCredentials]);

  return (
    <AppShell>
      {page === 'dashboard' && <OverviewDashboard />}
      {page === 'workflows' && <WorkflowsListPage />}
      {page === 'editor' && <CanvasEditorPage />}
      {page === 'credentials' && <CredentialsVaultPage />}
      {page === 'history' && <ExecutionHistoryPage />}
      {page === 'settings' && <SettingsPage />}
    </AppShell>
  );
}
