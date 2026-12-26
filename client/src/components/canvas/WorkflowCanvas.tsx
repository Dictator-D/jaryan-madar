import { useCallback, useEffect, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import { Plus, Sparkles } from 'lucide-react';
import clsx from 'clsx';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useUIStore } from '../../store/uiStore.ts';
import { useSettingsStore } from '../../store/settingsStore.ts';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { useI18n } from '../../i18n/index.ts';
import { CustomNodeCard } from './CustomNodeCard.tsx';
import { AnimatedEdge } from './AnimatedEdge.tsx';
import { CanvasControls } from './CanvasControls.tsx';
import { TactileButton } from '../common/TactileButton.tsx';
import { autoLayoutGraph } from '../../utils/layout.ts';

const nodeTypes: NodeTypes = {
  workflowNode: CustomNodeCard,
};

const edgeTypes: EdgeTypes = {
  animatedEdge: AnimatedEdge,
};

export function WorkflowCanvas() {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const onNodesChange = useCanvasStore((s) => s.onNodesChange);
  const onEdgesChange = useCanvasStore((s) => s.onEdgesChange);
  const onConnect = useCanvasStore((s) => s.onConnect);
  const selectNode = useCanvasStore((s) => s.selectNode);
  const isAnimatingLayout = useCanvasStore((s) => s.isAnimatingLayout);
  const setPositionedNodes = useCanvasStore((s) => s.setPositionedNodes);
  const workflowId = useCanvasStore((s) => s.workflowId);

  const setInspectorOpen = useUIStore((s) => s.setInspectorOpen);
  const setNodePickerOpen = useUIStore((s) => s.setNodePickerOpen);
  const setAiArchitectOpen = useUIStore((s) => s.setAiArchitectOpen);
  const showMinimap = useSettingsStore((s) => s.showMinimap);
  const isMobile = useIsMobile();
  const { fitView } = useReactFlow();
  const { t } = useI18n();

  const handleAutoLayout = useCallback(() => {
    const laidOut = autoLayoutGraph(nodes, edges, isMobile);
    setPositionedNodes(laidOut);
    setTimeout(() => {
      void fitView({ padding: isMobile ? 0.18 : 0.22, duration: 320 });
    }, 60);
  }, [nodes, edges, isMobile, setPositionedNodes, fitView]);

  // Smart responsive vertical/horizontal stacking on workflow load or viewport breakpoint switch
  useEffect(() => {
    if (nodes.length > 1) {
      const laidOut = autoLayoutGraph(nodes, edges, isMobile);
      setPositionedNodes(laidOut);
      const t = setTimeout(() => {
        void fitView({ padding: isMobile ? 0.16 : 0.22, duration: 280 });
      }, 90);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowId, isMobile]);

  const defaultEdgeOptions = useMemo(() => ({ type: 'animatedEdge' }), []);

  return (
    <div className={clsx('relative flex-1 min-h-0 w-full obsidian-dot-canvas', isAnimatingLayout && 'node-position-transition')}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_evt, node) => {
          selectNode(node.id);
          setInspectorOpen(true);
        }}
        onPaneClick={() => {
          selectNode(null);
          if (!isMobile) setInspectorOpen(false);
        }}
        fitView
        fitViewOptions={{ padding: 0.22 }}
        minZoom={0.25}
        maxZoom={1.75}
        proOptions={{ hideAttribution: true }}
        deleteKeyCode={['Backspace', 'Delete']}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="#1E2128"
        />
        {!isMobile && showMinimap && nodes.length > 0 && (
          <MiniMap
            position="bottom-right"
            nodeColor="#262A35"
            maskColor="rgba(12, 13, 16, 0.72)"
            style={{ width: 148, height: 96 }}
          />
        )}
      </ReactFlow>

      {nodes.length > 0 && <CanvasControls onAutoLayout={handleAutoLayout} />}

      {nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="pointer-events-auto max-w-sm w-full rounded-[16px] bg-[#13151A] border border-[#262A35] p-6 text-center">
            <h3 className="text-base font-semibold text-[#F3F4F6] mb-1.5">
              {t.editor.emptyCanvasTitle}
            </h3>
            <p className="text-sm text-[#9CA3AF] mb-5 leading-relaxed">
              {t.editor.emptyCanvasDesc}
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              <TactileButton variant="primary" onClick={() => setNodePickerOpen(true)}>
                <Plus size={16} strokeWidth={2} />
                {t.editor.addNode}
              </TactileButton>
              <TactileButton variant="secondary" onClick={() => setAiArchitectOpen(true)}>
                <Sparkles size={15} strokeWidth={1.75} className="text-[#7C6FF0]" />
                {t.editor.aiArchitect}
              </TactileButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
