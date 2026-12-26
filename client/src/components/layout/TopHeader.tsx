import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Languages,
  LayoutGrid,
  Loader2,
  Play,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RuntimeMode } from '@jaryan-madar/shared';
import { getRuntimeMode, onRuntimeModeChange } from '../../api/client.ts';
import { useUIStore } from '../../store/uiStore.ts';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useExecutionStore } from '../../store/executionStore.ts';
import { useSettingsStore } from '../../store/settingsStore.ts';
import { useI18n } from '../../i18n/index.ts';
import { playGlassTick } from '../../utils/sound.ts';
import { TactileButton } from '../common/TactileButton.tsx';
import { BrandMark } from '../common/BrandMark.tsx';

interface TopHeaderProps {
  onSave?: () => void;
  onRun?: () => void;
  onAutoLayout?: () => void;
  onExportJson?: () => void;
  onImportJson?: (file: File) => void;
  saving?: boolean;
}

export function TopHeader({
  onSave,
  onRun,
  onAutoLayout,
  onExportJson,
  onImportJson,
  saving,
}: TopHeaderProps) {
  const page = useUIStore((s) => s.page);
  const setAiArchitectOpen = useUIStore((s) => s.setAiArchitectOpen);
  const workflowName = useCanvasStore((s) => s.workflowName);
  const workflowActive = useCanvasStore((s) => s.workflowActive);
  const nodesCount = useCanvasStore((s) => s.nodes.length);
  const dirty = useCanvasStore((s) => s.dirty);
  const setMeta = useCanvasStore((s) => s.setMeta);
  const pastLen = useCanvasStore((s) => s.past.length);
  const futureLen = useCanvasStore((s) => s.future.length);
  const undo = useCanvasStore((s) => s.undo);
  const redo = useCanvasStore((s) => s.redo);
  const isRunning = useExecutionStore((s) => s.isRunning);
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const toggleSound = useSettingsStore((s) => s.toggleSound);
  const { t, lang, toggleLanguage } = useI18n();
  const [editingTitle, setEditingTitle] = useState(false);
  const [mode, setMode] = useState<RuntimeMode>(() => getRuntimeMode());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => onRuntimeModeChange(setMode), []);

  const isEditor = page === 'editor';

  const pageTitles: Record<string, string> = {
    dashboard: t.dashboard.title,
    workflows: t.workflows.title,
    credentials: t.nav.credentials,
    history: t.history.title,
    settings: t.settings.title,
  };

  return (
    <header className="h-[52px] lg:h-[56px] shrink-0 bg-[#13151A] border-b border-[#262A35] px-3 lg:px-4 flex items-center justify-between gap-2 z-20">
      {/* Start side: brand on mobile + title / inline editable workflow name */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <div className="lg:hidden shrink-0">
          <BrandMark size={26} />
        </div>

        {isEditor ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {editingTitle ? (
              <input
                type="text"
                autoFocus
                value={workflowName}
                onChange={(e) => setMeta({ name: e.target.value })}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={(e) => e.key === 'Enter' && setEditingTitle(false)}
                className="h-8 px-2.5 rounded-[8px] bg-[#1A1D24] border border-[#3A4052] text-sm font-semibold text-[#F3F4F6] w-full max-w-[260px]"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                className="text-sm font-semibold text-[#F3F4F6] hover:text-white truncate min-w-0 max-w-full sm:max-w-[280px] text-start px-1 py-1 rounded-[8px] hover:bg-[#222630] transition-colors"
              >
                {workflowName}
              </button>
            )}
            {dirty && (
              <span
                className="w-2 h-2 rounded-full bg-[#E5A93B] shrink-0"
                title="Unsaved changes"
              />
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm lg:text-base font-semibold text-[#F3F4F6] truncate">
              {pageTitles[page] || t.brand.name}
            </span>
            {mode === 'local' && (
              <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#D99B26]/14 border border-[#D99B26]/30 text-[#D99B26] text-[10px] font-medium">
                {lang === 'fa' ? 'محلی' : 'Local'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* End side actions — clean mobile layout with zero duplicate AI/autoLayout buttons */}
      <div className="flex items-center gap-1 lg:gap-2 shrink-0">
        {isEditor && (
          <>
            <div className="hidden xl:flex items-center gap-1 bg-[#1A1D24] p-0.5 rounded-[10px] border border-[#262A35]">
              <button
                type="button"
                onClick={() => setMeta({ active: !workflowActive })}
                className={`h-7 px-2.5 rounded-[8px] text-[11px] font-medium transition-colors ${
                  workflowActive
                    ? 'bg-[#2FB380]/18 text-[#2FB380]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                {workflowActive ? t.common.active : t.common.inactive}
              </button>
            </div>

            <div className="hidden md:flex items-center gap-1">
              <TactileButton
                variant="ghost"
                size="icon"
                disabled={pastLen === 0}
                onClick={undo}
                title={t.editor.undo}
                aria-label={t.editor.undo}
              >
                <Undo2 size={16} strokeWidth={1.75} />
              </TactileButton>
              <TactileButton
                variant="ghost"
                size="icon"
                disabled={futureLen === 0}
                onClick={redo}
                title={t.editor.redo}
                aria-label={t.editor.redo}
              >
                <Redo2 size={16} strokeWidth={1.75} />
              </TactileButton>
            </div>

            <div className="hidden lg:flex items-center">
              <TactileButton
                variant="secondary"
                size="icon"
                onClick={onAutoLayout}
                title={t.editor.autoLayout}
                aria-label={t.editor.autoLayout}
              >
                <LayoutGrid size={16} strokeWidth={1.75} />
              </TactileButton>
            </div>

            <div className="hidden lg:flex items-center gap-1.5">
              <TactileButton
                variant="secondary"
                size="icon"
                onClick={onExportJson}
                title={t.common.export}
                aria-label={t.common.export}
              >
                <Download size={16} strokeWidth={1.75} />
              </TactileButton>
              <TactileButton
                variant="secondary"
                size="icon"
                onClick={() => fileRef.current?.click()}
                title={t.common.import}
                aria-label={t.common.import}
              >
                <Upload size={16} strokeWidth={1.75} />
              </TactileButton>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && onImportJson) onImportJson(file);
                  e.target.value = '';
                }}
              />
            </div>

            {nodesCount > 0 && (
              <div className="hidden lg:flex items-center">
                <TactileButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setAiArchitectOpen(true)}
                >
                  <Sparkles size={15} strokeWidth={1.75} className="text-[#7C6FF0]" />
                  <span>{t.editor.aiArchitect}</span>
                </TactileButton>
              </div>
            )}

            <TactileButton
              variant="secondary"
              size="icon"
              className="h-9 w-9 min-h-[36px] min-w-[36px]"
              onClick={onSave}
              disabled={saving}
              title={t.editor.saveWorkflow}
              aria-label={t.editor.saveWorkflow}
            >
              {saving ? (
                <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <Save size={16} strokeWidth={1.75} />
              )}
            </TactileButton>

            <TactileButton
              variant="primary"
              className="h-9 lg:h-[40px] rounded-[11px] lg:rounded-[12px] px-3 lg:px-4 text-xs lg:text-sm font-semibold"
              disabled={isRunning}
              onClick={onRun}
              aria-label={t.editor.runWorkflow}
            >
              {isRunning ? (
                <Loader2 size={15} strokeWidth={2} className="animate-spin" />
              ) : (
                <Play size={15} strokeWidth={2} fill="currentColor" />
              )}
              <span className="hidden sm:inline">
                {isRunning ? t.editor.running : t.editor.runWorkflow}
              </span>
            </TactileButton>
          </>
        )}

        {/* Compact Sound Mute / Unmute Toggle */}
        <TactileButton
          variant="ghost"
          size="icon"
          onClick={() => {
            const wasOff = !soundEnabled;
            toggleSound();
            if (wasOff) setTimeout(playGlassTick, 20);
          }}
          title={soundEnabled ? t.settings.soundMute : t.settings.soundUnmute}
          aria-label={soundEnabled ? t.settings.soundMute : t.settings.soundUnmute}
          className={soundEnabled ? 'text-[#9CA3AF]' : 'text-[#646B7D]'}
        >
          {soundEnabled ? (
            <Volume2 size={16} strokeWidth={1.75} />
          ) : (
            <VolumeX size={16} strokeWidth={1.75} />
          )}
        </TactileButton>

        {/* Mobile language toggle (desktop has it on the Rail) */}
        {!isEditor && (
          <TactileButton
            variant="ghost"
            size="sm"
            className="lg:hidden min-h-[44px] min-w-[44px] px-2"
            onClick={toggleLanguage}
            aria-label="Toggle language"
          >
            <Languages size={17} strokeWidth={1.75} />
            <span className="text-xs font-semibold">{t.nav.language}</span>
          </TactileButton>
        )}
      </div>
    </header>
  );
}
