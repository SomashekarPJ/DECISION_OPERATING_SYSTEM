import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import { WorkflowStatus } from '../types/engine.ts';

interface StatusBadgeProps {
  status: WorkflowStatus;
  compact?: boolean;
}

const STATUS_META: Record<
  WorkflowStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  pass: { label: 'Pass', colorClass: 'text-pass', Icon: CheckCircle2 },
  warning: { label: 'Warning', colorClass: 'text-warning', Icon: AlertTriangle },
  critical: { label: 'Critical', colorClass: 'text-critical', Icon: AlertOctagon },
  review: { label: 'Review', colorClass: 'text-warning', Icon: Eye },
  escalated: { label: 'Escalated', colorClass: 'text-critical', Icon: ArrowUpRight },
  override: { label: 'Override', colorClass: 'text-signal', Icon: SlidersHorizontal },
};

export const StatusBadge: React.FC<StatusBadgeProps> = React.memo(({ status, compact = false }) => {
  const { label, colorClass, Icon } = STATUS_META[status] || STATUS_META.pass;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono font-medium uppercase ${compact ? 'text-[10px]' : 'text-[11px]'} ${colorClass}`}>
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
});

StatusBadge.displayName = 'StatusBadge';
