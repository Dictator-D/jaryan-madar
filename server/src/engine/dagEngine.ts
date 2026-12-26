import type { ExecutionDTO, WorkflowDTO, WorkflowEdgeDTO, WorkflowNodeDTO } from '@jaryan-madar/shared';
import { executionRepo } from '../db/repositories/executionRepo.js';
import { credentialRepo } from '../db/repositories/credentialRepo.js';
import { getNodeModule } from '../nodes/registry.js';
import { eventBus } from '../services/eventBus.js';
import { scrubString, scrubValue } from '../services/scrubService.js';
import { resolveDeep } from './expressionResolver.js';
import { LoopGuard } from './loopGuard.js';
import { runWithRetry } from './retryController.js';
import { DEFAULT_ERROR_CONFIG, type WorkflowItem } from './types.js';

export interface ExecuteWorkflowOptions {
  triggerType: 'manual' | 'schedule' | 'webhook';
  triggerPayload?: unknown;
  startNodeId?: string;
  executionId?: string;
  signal?: AbortSignal;
}

export async function executeWorkflow(
  workflow: WorkflowDTO,
  opts: ExecuteWorkflowOptions
): Promise<ExecutionDTO> {
  const exec = executionRepo.create({
    id: opts.executionId,
    workflowId: workflow.id,
    workflowName: workflow.name,
    triggerType: opts.triggerType,
  });

  const startedMs = Date.now();
  const controller = new AbortController();
  if (opts.signal) {
    opts.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  eventBus.emit({
    type: 'execution:started',
    executionId: exec.id,
    workflowId: workflow.id,
    startedAt: exec.startedAt,
  });

  const nodesById = new Map<string, WorkflowNodeDTO>();
  const nodeNamesById = new Map<string, string>();
  const outgoingBySource = new Map<string, WorkflowEdgeDTO[]>();
  const incomingCount = new Map<string, number>();

  for (const n of workflow.nodes) {
    nodesById.set(n.id, n);
    nodeNamesById.set(n.id, n.data.label || n.id);
    incomingCount.set(n.id, 0);
  }
  for (const e of workflow.edges) {
    const arr = outgoingBySource.get(e.source) ?? [];
    arr.push(e);
    outgoingBySource.set(e.source, arr);
    incomingCount.set(e.target, (incomingCount.get(e.target) ?? 0) + 1);
  }

  // Gather secret strings purely in-memory to scrub execution logs before persisting/streaming
  const allSecrets = credentialRepo.getAllRawSecretStrings();

  const allNodeOutputs = new Map<string, WorkflowItem[]>();
  const nodeOutputsByName = new Map<string, WorkflowItem[]>();
  const loopGuard = new LoopGuard(250);

  // Determine start trigger nodes
  let startNodes: WorkflowNodeDTO[] = [];
  if (opts.startNodeId && nodesById.has(opts.startNodeId)) {
    startNodes = [nodesById.get(opts.startNodeId)!];
  } else {
    const triggers = workflow.nodes.filter((n) => getNodeModule(n.data.nodeType)?.meta.isTrigger);
    if (opts.triggerType === 'webhook') {
      const wh = triggers.find((t) => t.data.nodeType === 'webhook_trigger');
      startNodes = wh ? [wh] : triggers.slice(0, 1);
    } else if (opts.triggerType === 'schedule') {
      const sch = triggers.find((t) => t.data.nodeType === 'schedule_trigger');
      startNodes = sch ? [sch] : triggers.slice(0, 1);
    } else {
      startNodes = triggers.length > 0 ? [triggers[0]] : workflow.nodes.filter((n) => (incomingCount.get(n.id) ?? 0) === 0);
    }
  }

  if (startNodes.length === 0 && workflow.nodes.length > 0) {
    startNodes = [workflow.nodes[0]];
  }

  // Queue of pending node activations
  interface QueueTask {
    nodeId: string;
    items: WorkflowItem[];
  }

  const queue: QueueTask[] = startNodes.map((n) => ({ nodeId: n.id, items: [] }));
  const mergeBuffers = new Map<string, { A: WorkflowItem[]; B: WorkflowItem[]; seenSources: Set<string> }>();

  let failedErrorSummary: string | null = null;

  try {
    while (queue.length > 0) {
      if (controller.signal.aborted) {
        throw new Error('Execution cancelled by user.');
      }

      const task = queue.shift()!;
      const node = nodesById.get(task.nodeId);
      if (!node) continue;

      const mod = getNodeModule(node.data.nodeType);
      if (!mod) {
        throw new Error(`Unknown node type "${node.data.nodeType}" on node "${node.data.label}".`);
      }

      const maxLoop =
        node.data.nodeType === 'loop_batches'
          ? Number(node.data.config?.maxIterations || 100) + 5
          : 250;
      loopGuard.enter(node.id, maxLoop);

      const errorConfig = {
        ...DEFAULT_ERROR_CONFIG,
        ...(node.data.errorConfig || {}),
      };

      const scrubbedInput = scrubValue(task.items, allSecrets);
      const stepStartMs = Date.now();
      let stepId = executionRepo.recordStepStart({
        executionId: exec.id,
        nodeId: node.id,
        nodeName: node.data.label || mod.meta.nameEn,
        nodeType: node.data.nodeType,
        attempt: 1,
        inputJson: scrubbedInput,
      });

      eventBus.emit({
        type: 'node:running',
        executionId: exec.id,
        nodeId: node.id,
        nodeName: node.data.label || mod.meta.nameEn,
        nodeType: node.data.nodeType,
        attempt: 1,
        inputJson: scrubbedInput,
        startedAt: new Date(stepStartMs).toISOString(),
      });

      let lastHttpStatus: number | null = null;
      const outcome = await runWithRetry(
        async () => {
          return await mod.execute(node.data.config || {}, {
            executionId: exec.id,
            workflowId: workflow.id,
            webhookId: workflow.webhookId,
            nodeId: node.id,
            nodeName: node.data.label || mod.meta.nameEn,
            inputItems: task.items,
            allNodeOutputs,
            nodeNamesById,
            getCredential: (credId) => (credId ? credentialRepo.getDecryptedById(credId) : null),
            resolveExpression: <T,>(value: T, item: WorkflowItem, itemIndex = 0) =>
              resolveDeep(value, {
                json: item,
                itemIndex,
                nodeOutputsByName,
                nowIso: new Date().toISOString(),
              }),
            getTriggerPayload: () => opts.triggerPayload,
            getSignal: () => controller.signal,
            setMeta: (meta) => {
              if (meta.httpStatus !== undefined) lastHttpStatus = meta.httpStatus;
            },
            logger: () => {
              // Step log captured silently; avoid leaking secrets to stdout
            },
          });
        },
        errorConfig,
        controller.signal,
        (nextAttempt) => {
          eventBus.emit({
            type: 'node:running',
            executionId: exec.id,
            nodeId: node.id,
            nodeName: node.data.label || mod.meta.nameEn,
            nodeType: node.data.nodeType,
            attempt: nextAttempt,
            inputJson: scrubbedInput,
            startedAt: new Date().toISOString(),
          });
        }
      );

      const durationMs = Date.now() - stepStartMs;
      const outgoing = outgoingBySource.get(node.id) ?? [];

      if (!outcome.ok) {
        const rawErrMsg = outcome.error?.message || 'Node execution failed';
        const safeErrMsg = scrubString(rawErrMsg, allSecrets);

        if (errorConfig.mode === 'continue_error_branch') {
          const errorOutput: Record<string, WorkflowItem[]> = {
            error: [
              {
                error: safeErrMsg,
                nodeId: node.id,
                nodeName: node.data.label,
                nodeType: node.data.nodeType,
                attempts: outcome.attempts,
                failedAt: new Date().toISOString(),
              },
            ],
          };

          executionRepo.recordStepFinish(stepId, {
            status: 'error',
            attempt: outcome.attempts,
            durationMs,
            outputJson: errorOutput,
            outputCount: 1,
            errorMessage: safeErrMsg,
            httpStatus: lastHttpStatus,
            portUsed: 'error',
          });

          eventBus.emit({
            type: 'node:completed',
            executionId: exec.id,
            nodeId: node.id,
            nodeName: node.data.label || mod.meta.nameEn,
            nodeType: node.data.nodeType,
            status: 'error',
            attempt: outcome.attempts,
            durationMs,
            outputJson: errorOutput,
            outputCount: 1,
            errorMessage: safeErrMsg,
            httpStatus: lastHttpStatus,
            portUsed: 'error',
            finishedAt: new Date().toISOString(),
          });

          const errorEdges = outgoing.filter((e) => (e.sourceHandle || '') === 'error');
          for (const edge of errorEdges) {
            eventBus.emit({
              type: 'edge:active',
              executionId: exec.id,
              source: edge.source,
              sourceHandle: 'error',
              target: edge.target,
            });
            queue.push({ nodeId: edge.target, items: errorOutput.error });
          }
          continue;
        }

        // Standard Stop Workflow on Error
        executionRepo.recordStepFinish(stepId, {
          status: 'error',
          attempt: outcome.attempts,
          durationMs,
          outputJson: null,
          outputCount: 0,
          errorMessage: safeErrMsg,
          httpStatus: lastHttpStatus,
          portUsed: null,
        });

        eventBus.emit({
          type: 'node:completed',
          executionId: exec.id,
          nodeId: node.id,
          nodeName: node.data.label || mod.meta.nameEn,
          nodeType: node.data.nodeType,
          status: 'error',
          attempt: outcome.attempts,
          durationMs,
          outputJson: null,
          outputCount: 0,
          errorMessage: safeErrMsg,
          httpStatus: lastHttpStatus,
          portUsed: null,
          finishedAt: new Date().toISOString(),
        });

        failedErrorSummary = `${node.data.label || node.id}: ${safeErrMsg}`;
        break;
      }

      const rawOutputs = outcome.value?.outputs || { main: [] };
      const scrubbedOutputs = scrubValue(rawOutputs, allSecrets) as Record<string, WorkflowItem[]>;
      const allOutItems = Object.values(rawOutputs).flat();
      allNodeOutputs.set(node.id, allOutItems);
      nodeOutputsByName.set(node.data.label || node.id, allOutItems);

      const usedPorts = Object.entries(rawOutputs)
        .filter(([, arr]) => arr.length > 0)
        .map(([p]) => p);

      executionRepo.recordStepFinish(stepId, {
        status: 'success',
        attempt: outcome.attempts,
        durationMs,
        outputJson: scrubbedOutputs,
        outputCount: allOutItems.length,
        errorMessage: null,
        httpStatus: outcome.value?.httpStatus ?? lastHttpStatus,
        portUsed: usedPorts.join(',') || 'main',
      });

      eventBus.emit({
        type: 'node:completed',
        executionId: exec.id,
        nodeId: node.id,
        nodeName: node.data.label || mod.meta.nameEn,
        nodeType: node.data.nodeType,
        status: 'success',
        attempt: outcome.attempts,
        durationMs,
        outputJson: scrubbedOutputs,
        outputCount: allOutItems.length,
        errorMessage: null,
        httpStatus: outcome.value?.httpStatus ?? lastHttpStatus,
        portUsed: usedPorts.join(',') || 'main',
        finishedAt: new Date().toISOString(),
      });

      // Route output items along matching outgoing edges
      for (const edge of outgoing) {
        const handle = edge.sourceHandle || 'main';
        if (handle === 'error') continue;
        const branchItems = rawOutputs[handle] ?? (handle === 'main' ? allOutItems : []);
        if (branchItems.length === 0) continue;

        eventBus.emit({
          type: 'edge:active',
          executionId: exec.id,
          source: edge.source,
          sourceHandle: handle,
          target: edge.target,
        });

        const targetNode = nodesById.get(edge.target);
        if (targetNode && targetNode.data.nodeType === 'merge_node') {
          const buf = mergeBuffers.get(targetNode.id) ?? { A: [], B: [], seenSources: new Set() };
          const tagged = branchItems.map((it) => ({
            ...it,
            __mergeBranch: edge.targetHandle === 'input_b' ? 'B' : 'A',
          }));
          if (edge.targetHandle === 'input_b') buf.B.push(...tagged);
          else buf.A.push(...tagged);
          buf.seenSources.add(edge.source);
          mergeBuffers.set(targetNode.id, buf);

          const expectedInputs = workflow.edges.filter((ed) => ed.target === targetNode.id).length;
          if (buf.seenSources.size >= expectedInputs || targetNode.data.config?.mode !== 'wait_all') {
            if (buf.seenSources.size >= Math.max(1, expectedInputs)) {
              const combined = [...buf.A, ...buf.B];
              mergeBuffers.delete(targetNode.id);
              queue.push({ nodeId: targetNode.id, items: combined });
            }
          }
          continue;
        }

        queue.push({ nodeId: edge.target, items: branchItems });
      }

      if (queue.length === 0 && mergeBuffers.size > 0) {
        for (const [mId, buf] of mergeBuffers.entries()) {
          queue.push({ nodeId: mId, items: [...buf.A, ...buf.B] });
        }
        mergeBuffers.clear();
      }
    }

    const totalDuration = Date.now() - startedMs;
    const finalStatus = failedErrorSummary ? 'error' : 'success';
    const finalExec = executionRepo.finish(exec.id, {
      status: finalStatus,
      durationMs: totalDuration,
      errorSummary: failedErrorSummary,
    })!;

    eventBus.emit({
      type: 'execution:finished',
      executionId: exec.id,
      workflowId: workflow.id,
      status: finalStatus,
      durationMs: totalDuration,
      errorSummary: failedErrorSummary,
      finishedAt: finalExec.finishedAt || new Date().toISOString(),
    });

    return finalExec;
  } catch (err) {
    const totalDuration = Date.now() - startedMs;
    const safeErr = scrubString(err instanceof Error ? err.message : String(err), allSecrets);
    const finalExec = executionRepo.finish(exec.id, {
      status: 'error',
      durationMs: totalDuration,
      errorSummary: safeErr,
    })!;

    eventBus.emit({
      type: 'execution:finished',
      executionId: exec.id,
      workflowId: workflow.id,
      status: 'error',
      durationMs: totalDuration,
      errorSummary: safeErr,
      finishedAt: finalExec.finishedAt || new Date().toISOString(),
    });

    return finalExec;
  }
}
