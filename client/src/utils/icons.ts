import {
  ArrowLeftRight,
  ArrowUpDown,
  Box,
  BrainCircuit,
  CalendarClock,
  CalendarDays,
  Clock,
  Code2,
  CopyMinus,
  Database,
  FileCode2,
  Filter,
  FolderOpen,
  GitBranch,
  Github,
  Globe,
  Hourglass,
  ListTree,
  Mail,
  Merge,
  MessageSquareShare,
  MonitorSmartphone,
  OctagonAlert,
  PlayCircle,
  Repeat,
  Rss,
  Search,
  Send,
  Sheet,
  Sigma,
  SlidersHorizontal,
  Split,
  Tags,
  Webhook,
  type LucideIcon,
} from 'lucide-react';
import type { NodeCategory } from '@jaryan-madar/shared';

const ICON_MAP: Record<string, LucideIcon> = {
  PlayCircle,
  Clock,
  Webhook,
  Rss,
  GitBranch,
  Split,
  Filter,
  Merge,
  Repeat,
  Hourglass,
  OctagonAlert,
  Code2,
  SlidersHorizontal,
  ListTree,
  Sigma,
  ArrowUpDown,
  CopyMinus,
  CalendarClock,
  CalendarDays,
  FileCode2,
  FolderOpen,
  ArrowLeftRight,
  Globe,
  Database,
  Send,
  Sheet,
  Github,
  MessageSquareShare,
  MonitorSmartphone,
  Mail,
  Search,
  BrainCircuit,
  Tags,
};

export function resolveNodeIcon(name?: string): LucideIcon {
  return (name && ICON_MAP[name]) || Box;
}

export const CATEGORY_META: Record<
  NodeCategory,
  { color: string; tint: string }
> = {
  triggers: { color: '#D99B26', tint: 'rgba(217, 155, 38, 0.14)' },
  logic: { color: '#4C7EF3', tint: 'rgba(76, 126, 243, 0.14)' },
  data: { color: '#2FA37C', tint: 'rgba(47, 163, 124, 0.14)' },
  network: { color: '#C95B6E', tint: 'rgba(201, 91, 110, 0.14)' },
  ai: { color: '#7C6FF0', tint: 'rgba(124, 111, 240, 0.14)' },
};

export function useMediaIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 1024;
}
