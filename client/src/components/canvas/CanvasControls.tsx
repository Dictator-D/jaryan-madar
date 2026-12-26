import { useReactFlow } from '@xyflow/react';
import {
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Minus,
  Plus,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useUIStore } from '../../store/uiStore.ts';
import { useSettingsStore } from '../../store/settingsStore.ts';
import { useI18n } from '../../i18n/index.ts';
import { TactileButton } from '../common/TactileButton.tsx';

interface CanvasControlsProps {
  onAutoLayout: () => void;
}

export function CanvasControls({ onAutoLayout }: CanvasControlsProps) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const setNodePickerOpen = useUIStore((s) => s.setNodePickerOpen);
  const setAiArchitectOpen = useUIStore((s) => s.setAiArchitectOpen);
  const consoleOpen = useUIStore((s) => s.consoleOpen);
  const setConsoleOpen = useUIStore((s) => s.setConsoleOpen);
  const showMinimap = useSettingsStore((s) => s.showMinimap);
  const toggleMinimap = useSettingsStore((s) => s.toggleMinimap);
  const { t, isRtl } = useI18n();

  return (
    <div
      className={`absolute z-20 flex items-center gap-1.5 ${
        isRtl ? 'left-3 lg:left-4' : 'right-3 lg:right-4'
      } top-3 lg:top-auto lg:bottom-4`}
    >
      {/* Floating Add Node + AI button group on canvas */}
      <div className="flex items-center gap-1 p-1 rounded-[12px] bg-[#13151AE6] border border-[#262A35] backdrop-blur-md">
        <TactileButton
          variant="primary"
          size="sm"
          className="h-9 px-3 rounded-[9px]"
          onClick={() => setNodePickerOpen(true)}
        >
          <Plus size={16} strokeWidth={2} />
          <span className="hidden sm:inline">{t.editor.addNode}</span>
        </TactileButton>

        <div className="flex lg:hidden items-center gap-0.5">
          <TactileButton
            variant="ghost"
            size="icon"
            className="h-9 w-9 min-h-[36px] min-w-[36px] text-[#7C6FF0]"
            onClick={() => setAiArchitectOpen(true)}
            title={t.editor.aiArchitect}
            aria-label={t.editor.aiArchitect}
          >
            <Sparkles size={16} strokeWidth={1.75} />
          </TactileButton>
          <TactileButton
            variant="ghost"
            size="icon"
            className="h-9 w-9 min-h-[36px] min-w-[36px]"
            onClick={onAutoLayout}
            title={t.editor.autoLayout}
            aria-label={t.editor.autoLayout}
          >
            <LayoutGrid size={15} strokeWidth={1.75} />
          </TactileButton>
        </div>

        <div className="hidden lg:flex items-center gap-0.5 border-s border-[#262A35] ps-1 ms-0.5">
          <TactileButton
            variant="ghost"
            size="icon"
            onClick={() => zoomIn({ duration: 180 })}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <Plus size={15} strokeWidth={1.75} />
          </TactileButton>
          <TactileButton
            variant="ghost"
            size="icon"
            onClick={() => zoomOut({ duration: 180 })}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <Minus size={15} strokeWidth={1.75} />
          </TactileButton>
          <TactileButton
            variant="ghost"
            size="icon"
            onClick={() => fitView({ padding: 0.2, duration: 280 })}
            title={t.editor.fitView}
            aria-label={t.editor.fitView}
          >
            <Maximize2 size={15} strokeWidth={1.75} />
          </TactileButton>
          <TactileButton
            variant="ghost"
            size="icon"
            onClick={onAutoLayout}
            title={t.editor.autoLayout}
            aria-label={t.editor.autoLayout}
          >
            <LayoutGrid size={15} strokeWidth={1.75} />
          </TactileButton>
          <TactileButton
            variant="ghost"
            size="icon"
            onClick={toggleMinimap}
            title={t.editor.minimap}
            aria-label={t.editor.minimap}
            className={showMinimap ? 'text-[#E85D3F]' : ''}
          >
            <MapIcon size={15} strokeWidth={1.75} />
          </TactileButton>
        </div>

        <TactileButton
          variant="ghost"
          size="icon"
          onClick={() => setConsoleOpen(!consoleOpen)}
          title={t.editor.console}
          aria-label={t.editor.console}
          className={consoleOpen ? 'text-[#E85D3F]' : ''}
        >
          <Terminal size={15} strokeWidth={1.75} />
        </TactileButton>
      </div>
    </div>
  );
}
