import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Globe,
  Layers,
  LayoutDashboard,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  apiGetEmployeeTasks,
  apiSelectTask,
  apiUpdateTaskStatus,
  ApiError,
} from '../lib/api';
import {
  formatDateTime,
  formatShortDate,
  getAssignmentStatusLabel,
  getPriorityLabel,
  getPriorityTextClass,
  getStatusLabel,
  getStatusTextClass,
  isOverdue,
} from '../lib/format';
import type {
  ConflictPayload,
  EmployeeTasksPayload,
  PublicUser,
  TaskDTO,
  TaskPriority,
  TaskStatus,
} from '../types';
import { AppShell, type NavItem } from './AppShell';
import { Modal } from './Modal';

interface EmployeeDashboardProps {
  user: PublicUser;
  onLogout: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', message: string) => void;
}

type EmployeeTab = 'overview' | 'all' | 'available' | 'selected' | 'in_progress' | 'completed';

export function EmployeeDashboard({ user, onLogout, onNotify }: EmployeeDashboardProps) {
  const [activeTab, setActiveTab] = useState<EmployeeTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<EmployeeTasksPayload>({
    all: [],
    available: [],
    selected: [],
    inProgress: [],
    completed: [],
    history: [],
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const [detailTask, setDetailTask] = useState<TaskDTO | null>(null);
  const [conflictModal, setConflictModal] = useState<{
    message: string;
    details: ConflictPayload | null;
  } | null>(null);

  const refreshTasks = useCallback(async (silent = false) => {
    if (!silent) setError(null);
    try {
      const res = await apiGetEmployeeTasks();
      setData(res.data);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to load your tasks.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTasks();
    const interval = window.setInterval(() => {
      refreshTasks(true);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [refreshTasks]);

  const navItems: NavItem[] = useMemo(
    () => [
      { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'all', label: 'All Tasks', icon: Globe, count: data.all.length },
      { id: 'available', label: 'Available Tasks', icon: Layers, count: data.available.length },
      { id: 'selected', label: 'My Selected', icon: ClipboardList, count: data.selected.length },
      { id: 'in_progress', label: 'My In Progress', icon: Clock, count: data.inProgress.length },
      { id: 'completed', label: 'My Completed', icon: CheckCircle2, count: data.completed.length },
    ],
    [data]
  );

  const filteredAll = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.all.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${t.taskId} ${t.title} ${t.category} ${t.description} ${t.assignee?.fullName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.all, searchQuery, priorityFilter, statusFilter]);

  const filteredAvailable = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.available.filter((t) => {
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${t.taskId} ${t.title} ${t.category} ${t.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.available, searchQuery, priorityFilter]);

  async function handleSelectTask(taskId: string) {
    setBusyTaskId(taskId);
    try {
      const res = await apiSelectTask(taskId);
      setConflictModal(null);
      setDetailTask(null);
      onNotify('success', res.message || `Task ${taskId} selected.`);
      await refreshTasks();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const details = (err.details || null) as ConflictPayload | null;
        setDetailTask(null);
        setConflictModal({
          message: err.message,
          details,
        });
        await refreshTasks(true);
      } else {
        onNotify('error', err instanceof Error ? err.message : 'Unable to select task.');
      }
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleStatusTransition(taskId: string, nextStatus: 'IN_PROGRESS' | 'DONE') {
    setBusyTaskId(taskId);
    try {
      const res = await apiUpdateTaskStatus(taskId, nextStatus);
      setDetailTask(null);
      onNotify('success', res.message || `Updated ${taskId}.`);
      await refreshTasks();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update task status.');
    } finally {
      setBusyTaskId(null);
    }
  }

  const firstName = user.fullName.split(' ')[0] || user.fullName;

  function renderTaskRowAction(task: TaskDTO) {
    const isBusy = busyTaskId === task.taskId;
    const isOwnedByMe = task.assignee?.userId === user.userId;

    if (task.status === 'AVAILABLE') {
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleSelectTask(task.taskId)}
          className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg whitespace-nowrap shrink-0"
        >
          {isBusy ? 'Checking...' : 'Select task'}
        </button>
      );
    }

    if (isOwnedByMe) {
      if (task.status === 'SELECTED') {
        return (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleStatusTransition(task.taskId, 'IN_PROGRESS')}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg whitespace-nowrap shrink-0"
          >
            {isBusy ? 'Updating...' : 'Start work'}
          </button>
        );
      }
      if (task.status === 'IN_PROGRESS') {
        return (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleStatusTransition(task.taskId, 'DONE')}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 rounded-lg whitespace-nowrap shrink-0"
          >
            {isBusy ? 'Completing...' : 'Mark as done'}
          </button>
        );
      }
      return (
        <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
          Completed · Locked
        </span>
      );
    }

    // Owned by another employee: globally visible, still runs server check if clicked
    return (
      <button
        type="button"
        disabled={isBusy}
        onClick={() => handleSelectTask(task.taskId)}
        title={`Currently ${getStatusLabel(task.status).toLowerCase()} by ${task.assignee?.fullName || 'another employee'}`}
        className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
      >
        {isBusy ? 'Checking...' : 'Select task'}
      </button>
    );
  }

  function renderTaskTable(
    items: TaskDTO[],
    emptyTitle: string,
    emptyText: string,
    emptyAction?: React.ReactNode
  ) {
    if (items.length === 0) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-900">{emptyTitle}</p>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">{emptyText}</p>
          {emptyAction ? <div className="mt-4">{emptyAction}</div> : null}
        </div>
      );
    }

    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="text-left font-medium px-5 py-3">Task ID</th>
                <th className="text-left font-medium px-4 py-3">Title &amp; Description</th>
                <th className="text-left font-medium px-4 py-3">Priority</th>
                <th className="text-left font-medium px-4 py-3">Deadline</th>
                <th className="text-left font-medium px-4 py-3">Status</th>
                <th className="text-left font-medium px-4 py-3">Assigned To</th>
                <th className="text-right font-medium px-5 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((task) => {
                const overdue = isOverdue(task.deadline, task.status);
                const isMine = task.assignee?.userId === user.userId;
                return (
                  <tr
                    key={task.taskId}
                    className={`hover:bg-slate-50/80 ${isMine ? 'bg-blue-50/20' : ''}`}
                  >
                    <td className="px-5 py-3.5 font-mono-data text-xs font-medium text-slate-700 whitespace-nowrap align-top">
                      {task.taskId}
                    </td>
                    <td className="px-4 py-3.5 min-w-[240px] max-w-md align-top">
                      <button
                        type="button"
                        onClick={() => setDetailTask(task)}
                        className="text-left group"
                      >
                        <p className="font-medium text-slate-900 group-hover:text-blue-700">
                          {task.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 leading-relaxed line-clamp-2">
                          {task.description}
                        </p>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap align-top">
                      <span className={`text-xs ${getPriorityTextClass(task.priority)}`}>
                        {getPriorityLabel(task.priority)}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3.5 font-mono-data text-xs whitespace-nowrap align-top ${
                        overdue ? 'text-red-700 font-semibold' : 'text-slate-600'
                      }`}
                    >
                      {formatShortDate(task.deadline)}
                      {overdue ? ' · Overdue' : ''}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap align-top">
                      <span className={`text-xs ${getStatusTextClass(task.status)}`}>
                        {getStatusLabel(task.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap align-top">
                      {task.assignee ? (
                        <span className="text-xs text-slate-800">
                          {task.assignee.fullName}
                          {isMine ? ' (You)' : ''}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap align-top">
                      {renderTaskRowAction(task)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      user={user}
      sectionLabel="Employee Workspace"
      activeNav={activeTab}
      navItems={navItems}
      onSelectNav={(id) => setActiveTab(id as EmployeeTab)}
      onLogout={onLogout}
      headerAction={
        <button
          type="button"
          onClick={() => refreshTasks()}
          aria-label="Refresh tasks"
          className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      {error ? (
        <div className="mb-6 flex items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => refreshTasks()} className="font-medium underline shrink-0">
            Retry
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-6">
          <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : null}

      {/* ---------- OVERVIEW TAB ---------- */}
      {!loading && activeTab === 'overview' ? (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                Welcome back, {firstName}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {user.jobTitle} · {user.department} — All published company tasks are visible below, including tasks claimed or completed by teammates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className="self-start sm:self-auto flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
            >
              <span>Filter all tasks</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 divide-x divide-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className="p-5 text-left hover:bg-slate-50"
            >
              <p className="text-xs font-medium text-slate-500">All tasks</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-slate-900">
                {data.all.length}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('available')}
              className="p-5 text-left hover:bg-slate-50"
            >
              <p className="text-xs font-medium text-slate-500">Available</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-slate-700">
                {data.available.length}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('selected')}
              className="p-5 text-left hover:bg-slate-50"
            >
              <p className="text-xs font-medium text-slate-500">My selected</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-blue-700">
                {data.selected.length}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('in_progress')}
              className="p-5 text-left hover:bg-slate-50"
            >
              <p className="text-xs font-medium text-slate-500">My in progress</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-amber-700">
                {data.inProgress.length}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('completed')}
              className="p-5 text-left hover:bg-slate-50 col-span-2 lg:col-span-1"
            >
              <p className="text-xs font-medium text-slate-500">My completed</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-emerald-700">
                {data.completed.length}
              </p>
            </button>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">All published workspace tasks</h2>
              <span className="text-xs text-slate-500 font-mono-data">
                {data.all.length} total · {data.available.length} available
              </span>
            </div>
            {renderTaskTable(
              data.all,
              'No tasks published yet',
              'Once an administrator publishes tasks, every employee can view them here.'
            )}
          </section>
        </div>
      ) : null}

      {/* ---------- ALL TASKS (GLOBAL VISIBILITY) TAB ---------- */}
      {!loading && activeTab === 'all' ? (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              All workspace tasks
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Global view of every task published by the Admin, including tasks currently selected, in progress, or completed by teammates. You can only manage progress on tasks assigned to you.
            </p>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start">
              {(['ALL', 'AVAILABLE', 'SELECTED', 'IN_PROGRESS', 'DONE'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'ALL' ? 'All tasks' : getStatusLabel(status)}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, title, or owner"
                  className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
                aria-label="Filter tasks by priority"
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                <option value="ALL">All priorities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
          </div>

          {renderTaskTable(
            filteredAll,
            'No tasks match these filters',
            'Clear your search query or choose another status filter to view all published tasks.',
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('ALL');
                setPriorityFilter('ALL');
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : null}

      {/* ---------- AVAILABLE TASKS TAB ---------- */}
      {!loading && activeTab === 'available' ? (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              Available tasks
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Unassigned tasks ready to claim. Assigned and completed tasks remain visible in the All Tasks view.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search available tasks"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
              aria-label="Filter available tasks by priority"
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              <option value="ALL">All priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          {renderTaskTable(
            filteredAvailable,
            'No available tasks right now',
            searchQuery || priorityFilter !== 'ALL'
              ? 'Try clearing your search or priority filter to inspect all open tasks.'
              : 'Every published task is currently assigned or completed. View All Tasks to see current owners.',
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              View all tasks
            </button>
          )}
        </div>
      ) : null}

      {/* ---------- SELECTED TASKS TAB ---------- */}
      {!loading && activeTab === 'selected' ? (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              My selected tasks
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Tasks assigned to your account that have not started yet. Start work when you begin executing a task.
            </p>
          </div>
          {renderTaskTable(
            data.selected,
            'No selected tasks waiting to start',
            'Pick an available task from All Tasks or Available Tasks to add it to your queue.',
            <button
              type="button"
              onClick={() => setActiveTab('available')}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              Browse available tasks
            </button>
          )}
        </div>
      ) : null}

      {/* ---------- IN PROGRESS TAB ---------- */}
      {!loading && activeTab === 'in_progress' ? (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              My in progress tasks
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Once you mark a task as Done, it remains visible to all employees as Completed and stays locked unless reopened by an Admin.
            </p>
          </div>
          {renderTaskTable(
            data.inProgress,
            'No tasks currently in progress',
            'Start one of your selected tasks to track ongoing progress here.'
          )}
        </div>
      ) : null}

      {/* ---------- COMPLETED & HISTORY TAB ---------- */}
      {!loading && activeTab === 'completed' ? (
        <div className="space-y-8">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              My completed tasks &amp; history
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Completed tasks remain visible to all employees with their completion status and owner name. Only an Admin can reopen them.
            </p>
          </div>

          {renderTaskTable(
            data.completed,
            'No completed tasks yet',
            'Tasks you mark as Done will be archived here with completion timestamps.'
          )}

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Your assignment log</h2>
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {data.history.length === 0 ? (
                <p className="px-6 py-10 text-sm text-slate-500 text-center">
                  No historical assignment records for your account yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="text-left font-medium px-5 py-3">Record</th>
                        <th className="text-left font-medium px-4 py-3">Task</th>
                        <th className="text-left font-medium px-4 py-3">Status</th>
                        <th className="text-left font-medium px-4 py-3">Selected At</th>
                        <th className="text-left font-medium px-5 py-3">Completed At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.history.map((h) => (
                        <tr key={h.assignmentId}>
                          <td className="px-5 py-3 font-mono-data text-xs text-slate-600 whitespace-nowrap">
                            {h.assignmentId}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{h.taskTitle}</p>
                            <p className="font-mono-data text-xs text-slate-500">{h.taskId}</p>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                            {getAssignmentStatusLabel(h.assignmentStatus)}
                          </td>
                          <td className="px-4 py-3 font-mono-data text-xs text-slate-600 whitespace-nowrap">
                            {formatDateTime(h.assignedAt)}
                          </td>
                          <td className="px-5 py-3 font-mono-data text-xs text-slate-600 whitespace-nowrap">
                            {formatDateTime(h.completedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : null}

      {/* ---------- TASK DETAIL MODAL ---------- */}
      <Modal
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask ? `${detailTask.taskId} · ${detailTask.title}` : 'Task details'}
        subtitle={
          detailTask
            ? `${detailTask.category} · ${getPriorityLabel(detailTask.priority)} priority · Due ${formatShortDate(detailTask.deadline)}`
            : ''
        }
      >
        {detailTask ? (
          <div className="space-y-5">
            <p className="text-sm text-slate-700 leading-relaxed">{detailTask.description}</p>
            <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-100 text-xs">
              <div>
                <p className="text-slate-500">Current status</p>
                <p className={`mt-1 ${getStatusTextClass(detailTask.status)}`}>
                  {getStatusLabel(detailTask.status)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Assigned employee</p>
                <p className="mt-1 font-medium text-slate-900">
                  {detailTask.assignee
                    ? `${detailTask.assignee.fullName}${detailTask.assignee.userId === user.userId ? ' (You)' : ''}`
                    : 'Unassigned'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailTask(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Close
              </button>
              {renderTaskRowAction(detailTask)}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ---------- DUPLICATE TASK SELECTION CONFLICT POPUP ---------- */}
      <Modal
        open={Boolean(conflictModal)}
        onClose={() => setConflictModal(null)}
        title="Task unavailable"
        subtitle="Only one employee can be assigned to a task at a time."
        maxWidth="max-w-xl"
      >
        {conflictModal ? (
          <div className="space-y-5">
            <div className="flex items-start gap-3 px-4 py-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-sm">
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{conflictModal.message}</p>
            </div>

            {conflictModal.details ? (
              <div className="grid grid-cols-3 gap-4 px-4 py-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                <div>
                  <p className="text-slate-500">Task ID</p>
                  <p className="mt-1 font-mono-data font-medium text-slate-900">
                    {conflictModal.details.taskId}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Current owner</p>
                  <p className="mt-1 font-medium text-slate-900 truncate">
                    {conflictModal.details.assignedTo}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Current status</p>
                  <p className={`mt-1 ${getStatusTextClass(conflictModal.details.taskStatus)}`}>
                    {getStatusLabel(conflictModal.details.taskStatus)}
                  </p>
                </div>
              </div>
            ) : null}

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Other available tasks
              </h3>
              {conflictModal.details?.availableTasks?.length ? (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {conflictModal.details.availableTasks.map((alt) => (
                    <div
                      key={alt.taskId}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{alt.title}</p>
                        <p className="text-xs text-slate-500 font-mono-data">
                          {alt.taskId} · {getPriorityLabel(alt.priority)} · Due {formatShortDate(alt.deadline)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyTaskId === alt.taskId}
                        onClick={() => handleSelectTask(alt.taskId)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
                      >
                        {busyTaskId === alt.taskId ? 'Claiming...' : 'Select'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  There are currently no other unassigned tasks available. Check back once an administrator publishes new tasks.
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConflictModal(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}
