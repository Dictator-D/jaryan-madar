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
  const isRunning = useExecutionStore((s) => s.isRunning);
  const activeEdgeIds = useExecutionStore((s) => s.activeEdgeIds);

  const key = `${source}:${sourceHandleId || 'main'}->${target}`;
  const isTraversed = activeEdgeIds.has(key);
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

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: baseColor,
          strokeWidth: selected || isTraversed ? 2.2 : 1.75,
          opacity: isTraversed || selected ? 1 : 0.78,
        }}
      />
      {(isRunning || isTraversed) && (
        <path
          d={edgePath}
          fill="none"
          stroke={isRunning ? '#E5A93B' : baseColor}
          strokeWidth={2.4}
          strokeLinecap="round"
          className="edge-running-path pointer-events-none"
        />
      )}
    </>
  );
}
