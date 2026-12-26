import type { NodeCatalogEntry } from '@jaryan-madar/shared';
import type { ServerNodeModule } from '../engine/types.js';

import { manualTriggerNode } from './triggers/manualTrigger.js';
import { scheduleTriggerNode } from './triggers/scheduleTrigger.js';
import { webhookTriggerNode } from './triggers/webhookTrigger.js';
import { rssTriggerNode } from './triggers/rssTrigger.js';

import { ifConditionNode } from './logic/ifCondition.js';
import { switchNode } from './logic/switchNode.js';
import { filterNode } from './logic/filterNode.js';
import { mergeNode } from './logic/mergeNode.js';
import { loopBatchesNode } from './logic/loopBatches.js';
import { waitDelayNode } from './logic/waitDelay.js';
import { stopAndErrorNode } from './logic/stopAndError.js';

import { codeJsNode } from './data/codeJs.js';
import { editFieldsNode } from './data/editFields.js';
import { splitOutNode } from './data/splitOut.js';
import { aggregateNode } from './data/aggregate.js';
import { sortLimitNode } from './data/sortLimit.js';
import { removeDuplicatesNode } from './data/removeDuplicates.js';
import { dateTimeNode } from './data/dateTime.js';
import { htmlExtractorNode } from './data/htmlExtractor.js';
import { formatConverterNode } from './data/formatConverter.js';

import { httpRequestNode } from './network/httpRequest.js';
import { kvStorageNode } from './network/kvStorage.js';
import { telegramNode } from './network/telegram.js';
import { githubNode } from './network/github.js';
import { discordNode } from './network/discord.js';
import { sendEmailNode } from './network/sendEmail.js';
import { webSearchNode } from './network/webSearch.js';
import { googleGmailNode } from './network/googleGmail.js';
import { googleDriveNode } from './network/googleDrive.js';
import { googleSheetsNode } from './network/googleSheets.js';
import { googleCalendarNode } from './network/googleCalendar.js';
import { browserAgentNode } from './network/browserAgent.js';

import { aiAgentNode } from './ai/aiAgent.js';
import { aiClassifierNode } from './ai/aiClassifier.js';

const ALL_NODES: ServerNodeModule[] = [
  // Triggers (4)
  manualTriggerNode,
  scheduleTriggerNode,
  webhookTriggerNode,
  rssTriggerNode,
  // Logic & Flow (7)
  ifConditionNode,
  switchNode,
  filterNode,
  mergeNode,
  loopBatchesNode,
  waitDelayNode,
  stopAndErrorNode,
  // Data & Transform (9)
  codeJsNode,
  editFieldsNode,
  splitOutNode,
  aggregateNode,
  sortLimitNode,
  removeDuplicatesNode,
  dateTimeNode,
  htmlExtractorNode,
  formatConverterNode,
  // Network & Apps (12)
  httpRequestNode,
  kvStorageNode,
  telegramNode,
  githubNode,
  discordNode,
  sendEmailNode,
  webSearchNode,
  googleGmailNode,
  googleDriveNode,
  googleSheetsNode,
  googleCalendarNode,
  browserAgentNode,
  // AI & Agents (2)
  aiAgentNode,
  aiClassifierNode,
];

const registryMap = new Map<string, ServerNodeModule>();
for (const mod of ALL_NODES) {
  registryMap.set(mod.meta.type, mod);
}

export function getNodeModule(nodeType: string): ServerNodeModule | undefined {
  return registryMap.get(nodeType);
}

export function listNodeCatalog(): NodeCatalogEntry[] {
  return ALL_NODES.map((m) => m.meta);
}

export function listNodeTypes(): string[] {
  return ALL_NODES.map((m) => m.meta.type);
}
