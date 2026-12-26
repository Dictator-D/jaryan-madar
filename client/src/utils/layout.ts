import dagre from 'dagre';
import type { RFWorkflowEdge, RFWorkflowNode } from '../store/canvasStore.ts';

const NODE_WIDTH = 240;
const NODE_HEIGHT = 96;

export function autoLayoutGraph(
  nodes: RFWorkflowNode[],
  edges: RFWorkflowEdge[],
  isMobile: boolean
): RFWorkflowNode[] {
  if (nodes.length === 0) return nodes;

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  // Horizontal (LR) on desktop, vertical (TB) on mobile so wires never zigzag across cards!
  g.setGraph({
    rankdir: isMobile ? 'TB' : 'LR',
    nodesep: isMobile ? 48 : 56,
    ranksep: isMobile ? 76 : 96,
    marginx: 40,
    marginy: 40,
  });

  for (const node of nodes) {
    g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  return nodes.map((node) => {
    const pos = g.node(node.id);
    return {
      ...node,
      position: {
        x: Math.round(pos.x - NODE_WIDTH / 2),
        y: Math.round(pos.y - NODE_HEIGHT / 2),
      },
    };
  });
}
