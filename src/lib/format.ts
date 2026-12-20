import type { AssignmentStatus, TaskPriority, TaskStatus } from '../types';

export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const normalized = isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: isoDate.length === 10 ? 'UTC' : undefined,
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function isOverdue(deadline: string, status: TaskStatus): boolean {
  if (status === 'DONE') return false;
  const today = new Date().toISOString().slice(0, 10);
  return deadline < today;
}

export function getStatusLabel(status: TaskStatus): string {
  switch (status) {
    case 'AVAILABLE':
      return 'Available';
    case 'SELECTED':
      return 'Selected';
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'DONE':
      return 'Done';
  }
}

export function getStatusTextClass(status: TaskStatus): string {
  switch (status) {
    case 'AVAILABLE':
      return 'text-slate-600 font-medium';
    case 'SELECTED':
      return 'text-blue-700 font-medium';
    case 'IN_PROGRESS':
      return 'text-amber-700 font-medium';
    case 'DONE':
      return 'text-emerald-700 font-medium';
  }
}

export function getAssignmentStatusLabel(status: AssignmentStatus): string {
  switch (status) {
    case 'SELECTED':
      return 'Selected';
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'COMPLETED':
      return 'Completed';
    case 'UNASSIGNED':
      return 'Unassigned';
    case 'REOPENED':
      return 'Reopened';
    case 'REASSIGNED':
      return 'Reassigned';
  }
}

export function getPriorityLabel(priority: TaskPriority): string {
  switch (priority) {
    case 'CRITICAL':
      return 'Critical';
    case 'HIGH':
      return 'High';
    case 'MEDIUM':
      return 'Medium';
    case 'LOW':
      return 'Low';
  }
}

export function getPriorityTextClass(priority: TaskPriority): string {
  switch (priority) {
    case 'CRITICAL':
      return 'text-red-700 font-semibold';
    case 'HIGH':
      return 'text-amber-700 font-medium';
    case 'MEDIUM':
      return 'text-slate-700 font-medium';
    case 'LOW':
      return 'text-slate-500';
  }
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
