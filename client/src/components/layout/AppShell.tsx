import type { ReactNode } from 'react';
import { NavRail } from './NavRail.tsx';
import { MobileDock } from './MobileDock.tsx';
import { ToastHost } from '../common/ToastHost.tsx';
import { AiDiagnosisPanel } from '../ai/AiDiagnosisPanel.tsx';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-[100dvh] w-full bg-[#0C0D10] text-[#F3F4F6] overflow-hidden">
      <NavRail />
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {children}
      </main>
      <MobileDock />
      <ToastHost />
      <AiDiagnosisPanel />
    </div>
  );
}
