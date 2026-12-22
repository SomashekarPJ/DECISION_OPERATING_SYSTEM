import React from 'react';
import { RiskStatus, WorkflowState } from '../types/decisionPlatform.ts';

export function statusColorClass(status: RiskStatus): string {
  if (status === 'critical') return 'text-[#F87171]';
  if (status === 'warning') return 'text-[#FBBF24]';
  return 'text-[#4ADE80]';
}

export function statusLabel(status: RiskStatus): string {
  if (status === 'critical') return 'Critical';
  if (status === 'warning') return 'Warning';
  return 'Passing';
}

export function workflowLabel(state: WorkflowState): string {
  const map: Record<WorkflowState, string> = {
    open: 'Open',
    approved: 'Approved',
    overridden: 'Overridden',
    flagged: 'Flagged',
    escalated: 'Escalated',
    resolved: 'Resolved',
  };
  return map[state];
}

export function workflowColorClass(state: WorkflowState): string {
  if (state === 'escalated') return 'text-[#F87171]';
  if (state === 'flagged' || state === 'overridden') return 'text-[#FBBF24]';
  if (state === 'resolved' || state === 'approved') return 'text-[#4ADE80]';
  return 'text-[#94A3B8]';
}

export function formatUtcTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  } catch {
    return iso;
  }
}

export const StatusText: React.FC<{ status: RiskStatus; className?: string }> = ({ status, className = '' }) => (
  <span className={`font-mono text-xs font-medium uppercase tracking-wide ${statusColorClass(status)} ${className}`}>
    {statusLabel(status)}
  </span>
);
