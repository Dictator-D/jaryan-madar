import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/react';
import { useExecutionStore } from '../../store/executionStore.ts';

export function AnimatedEdge({
  id,
  source,
  sourceHandleId,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
}: EdgeProps) {
  const activeEdgeIds = useExecutionStore((s) => s.activeEdgeIds);
  const pulsingEdgeIds = useExecutionStore((s) => s.pulsingEdgeIds);

  const key = `${source}:${sourceHandleId || 'main'}->${target}`;
  const isTraversed = activeEdgeIds.has(key);
  const isPulsing = pulsingEdgeIds.has(key);
  const isErrorEdge = sourceHandleId === 'error';
  const isTrueEdge = sourceHandleId === 'true';
  const isFalseEdge = sourceHandleId === 'false';

  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const baseColor = isErrorEdge
    ? '#E05252'
    : isTrueEdge
      ? '#2FB380'
      : isFalseEdge
        ? '#C95B6E'
        : isTraversed
          ? '#2FB380'
          : selected
            ? '#E85D3F'
            : '#3A4052';

  const sparkFilterId = `spark-glow-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <>
      {isPulsing && (
        <defs>
          <filter id={sparkFilterId} x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: isPulsing ? 'rgba(255, 248, 224, 0.72)' : baseColor,
          strokeWidth: isPulsing ? 2.6 : selected || isTraversed ? 2.2 : 1.75,
          opacity: isPulsing || isTraversed || selected ? 1 : 0.72,
          transition: 'stroke 240ms ease, stroke-width 200ms ease, opacity 200ms ease',
        }}
      />

      {isTraversed && !isPulsing && (
        <path
          d={edgePath}
          fill="none"
          stroke={baseColor}
          strokeWidth={2.2}
          strokeLinecap="round"
          className="edge-running-path pointer-events-none"
          style={{ opacity: 0.75 }}
        />
      )}

      {isPulsing && (
        <g className="pointer-events-none">
          {/* Bright electric surge line trailing behind the spark */}
          <path
            d={edgePath}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={3}
            strokeLinecap="round"
            className="edge-electric-surge"
            style={{ opacity: 0.85 }}
          />
          {/* Traveling bright white bulb spark */}
          <circle
            r={5.2}
            fill="#FFFFFF"
            filter={`url(#${sparkFilterId})`}
          >
            <animateMotion
              dur="0.46s"
              repeatCount="1"
              fill="freeze"
              path={edgePath}
            />
          </circle>
          <circle r={2.8} fill="#FFF8DC">
            <animateMotion
              dur="0.46s"
              repeatCount="1"
              fill="freeze"
              path={edgePath}
            />
          </circle>
        </g>
      )}
    </>
  );
}
