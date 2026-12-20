import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  History,
  LayoutDashboard,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  AlertCircle,
} from 'lucide-react';
import {
  apiCreateTask,
  apiDeleteTask,
  apiGetAdminEmployees,
  apiGetAdminHistory,
  apiGetAdminStats,
  apiGetAdminTasks,
  apiReassignTask,
  apiReopenTask,
  apiResetWorkspace,
  apiSimulateRace,
  apiUnassignTask,
  apiUpdateTask,
} from '../lib/api';
import {
  formatDateTime,
  formatShortDate,
  getAssignmentStatusLabel,
  getInitials,
  getPriorityLabel,
  getPriorityTextClass,
  getStatusLabel,
  getStatusTextClass,
  isOverdue,
} from '../lib/format';
import type {
  AssignmentHistoryDTO,
  DashboardStatsDTO,
  EmployeeSummaryDTO,
  PublicUser,
  RaceSimulationResult,
  TaskDTO,
  TaskPriority,
  TaskStatus,
} from '../types';
import { AppShell, type NavItem } from './AppShell';
import { Modal } from './Modal';
import { TaskFormModal } from './TaskFormModal';

interface AdminDashboardProps {
  user: PublicUser;
  onLogout: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', message: string) => void;
}

type AdminTab = 'overview' | 'tasks' | 'employees' | 'history' | 'concurrency';

export function AdminDashboard({ user, onLogout, onNotify }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stats, setStats] = useState<DashboardStatsDTO | null>(null);
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [employees, setEmployees] = useState<EmployeeSummaryDTO[]>([]);
  const [history, setHistory] = useState<AssignmentHistoryDTO[]>([]);

  // Filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [historyTaskFilter, setHistoryTaskFilter] = useState('');

  // Modals
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskDTO | null>(null);
  const [reassignTarget, setReassignTarget] = useState<TaskDTO | null>(null);
  const [reassignUserId, setReassignUserId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const [confirmUnassign, setConfirmUnassign] = useState<TaskDTO | null>(null);
  const [unassignReason, setUnassignReason] = useState('');

  const [confirmReopen, setConfirmReopen] = useState<TaskDTO | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const [confirmDelete, setConfirmDelete] = useState<TaskDTO | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeSummaryDTO | null>(null);

  const [taskHistoryModal, setTaskHistoryModal] = useState<{ task: TaskDTO; records: AssignmentHistoryDTO[] } | null>(null);

  // Concurrency test
  const [raceTaskId, setRaceTaskId] = useState('');
  const [raceEmpA, setRaceEmpA] = useState('');
  const [raceEmpB, setRaceEmpB] = useState('');
  const [raceRunning, setRaceRunning] = useState(false);
  const [raceResult, setRaceResult] = useState<RaceSimulationResult | null>(null);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const refreshAll = useCallback(async () => {
    setError(null);
    try {
      const [statsRes, tasksRes, empsRes, histRes] = await Promise.all([
        apiGetAdminStats(),
        apiGetAdminTasks(),
        apiGetAdminEmployees(),
        apiGetAdminHistory(),
      ]);
      setStats(statsRes.data);
      setTasks(tasksRes.data);
      setEmployees(empsRes.data);
      setHistory(histRes.data);

      // Keep default concurrency dropdowns populated
      const avail = tasksRes.data.find((t) => t.status === 'AVAILABLE');
      setRaceTaskId((prev) =>
        prev && tasksRes.data.some((t) => t.taskId === prev) ? prev : avail?.taskId || tasksRes.data[0]?.taskId || ''
      );
      setRaceEmpA((prev) => prev || empsRes.data[0]?.userId || '');
      setRaceEmpB((prev) => prev || empsRes.data[1]?.userId || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const navItems: NavItem[] = useMemo(
    () => [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'tasks', label: 'Task Management', icon: ClipboardList, count: stats?.totalTasks },
      { id: 'employees', label: 'Employees', icon: Users, count: stats?.totalEmployees },
      { id: 'history', label: 'Assignment History', icon: History, count: history.length },
      { id: 'concurrency', label: 'Concurrency Check', icon: ShieldAlert },
    ],
    [stats, history.length]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${t.taskId} ${t.title} ${t.category} ${t.assignee?.fullName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, searchQuery, statusFilter, priorityFilter]);

  const filteredHistory = useMemo(() => {
    const q = historyTaskFilter.trim().toLowerCase();
    if (!q) return history;
    return history.filter((h) =>
      `${h.assignmentId} ${h.taskId} ${h.taskTitle} ${h.fullName} ${h.assignmentStatus}`
        .toLowerCase()
        .includes(q)
    );
  }, [history, historyTaskFilter]);

  async function handleSaveTask(payload: {
    title: string;
    description: string;
    priority: TaskPriority;
    deadline: string;
    category: string;
  }) {
    if (editingTask) {
      const res = await apiUpdateTask(editingTask.taskId, payload);
      onNotify('success', res.message || `Updated ${editingTask.taskId}.`);
    } else {
      const res = await apiCreateTask(payload);
      onNotify('success', res.message || `Published ${res.data.taskId}.`);
    }
    await refreshAll();
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setActionBusy(true);
    try {
      const res = await apiDeleteTask(confirmDelete.taskId);
      onNotify('success', res.message || `Deleted ${confirmDelete.taskId}.`);
      setConfirmDelete(null);
      await refreshAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to delete task.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmUnassign() {
    if (!confirmUnassign) return;
    setActionBusy(true);
    try {
      const res = await apiUnassignTask(confirmUnassign.taskId, unassignReason);
      onNotify('success', res.message || 'Task unassigned.');
      setConfirmUnassign(null);
      setUnassignReason('');
      await refreshAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to unassign task.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmReopen() {
    if (!confirmReopen) return;
    setActionBusy(true);
    try {
      const res = await apiReopenTask(confirmReopen.taskId, reopenReason);
      onNotify('success', res.message || 'Task reopened.');
      setConfirmReopen(null);
      setReopenReason('');
      await refreshAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to reopen task.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmReassign(e: React.FormEvent) {
    e.preventDefault();
    if (!reassignTarget || !reassignUserId) return;
    setActionBusy(true);
    try {
      const res = await apiReassignTask(reassignTarget.taskId, reassignUserId, reassignReason);
      onNotify('success', res.message || 'Task reassigned.');
      setReassignTarget(null);
      setReassignUserId('');
      setReassignReason('');
      await refreshAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to reassign task.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRunRaceTest(e: React.FormEvent) {
    e.preventDefault();
    if (!raceTaskId || !raceEmpA || !raceEmpB) return;
    setRaceRunning(true);
    setRaceResult(null);
    try {
      const res = await apiSimulateRace(raceTaskId, raceEmpA, raceEmpB);
      setRaceResult(res.data);
      const winners = res.data.results.filter((r) => r.status === 'SUCCEEDED').length;
      if (winners === 1) {
        onNotify('success', `Atomic lock verified on ${raceTaskId}: 1 request succeeded, 1 blocked (409).`);
      } else {
        onNotify('info', `Both requests were blocked because ${raceTaskId} was already assigned or completed.`);
      }
      await refreshAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setRaceRunning(false);
    }
  }

  async function handleResetWorkspace() {
    setActionBusy(true);
    try {
      const res = await apiResetWorkspace();
      setRaceResult(null);
      setConfirmResetOpen(false);
      onNotify('success', res.message || 'Workspace reset to initial 10 available tasks.');
      await refreshAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to reset workspace.');
    } finally {
      setActionBusy(false);
    }
  }

  function openTaskHistory(task: TaskDTO) {
    const records = history.filter((h) => h.taskId === task.taskId);
    setTaskHistoryModal({ task, records });
  }

  function openReassign(task: TaskDTO) {
    setReassignTarget(task);
    const defaultEmp = employees.find((e) => e.userId !== task.assignee?.userId) || employees[0];
    setReassignUserId(defaultEmp?.userId || '');
    setReassignReason('');
  }

  const totalCount = stats?.totalTasks || 1;

  return (
    <AppShell
      user={user}
      sectionLabel="Admin Workspace"
      activeNav={activeTab}
      navItems={navItems}
      onSelectNav={(id) => setActiveTab(id as AdminTab)}
      onLogout={onLogout}
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshAll}
            aria-label="Refresh workspace data"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setTaskModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New task</span>
          </button>
        </div>
      }
    >
      {error ? (
        <div className="mb-6 flex items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={refreshAll} className="font-medium underline shrink-0">
            Retry
          </button>
        </div>
      ) : null}

      {loading && !stats ? (
        <div className="space-y-6">
          <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : null}

      {/* ---------- OVERVIEW TAB ---------- */}
      {!loading && activeTab === 'overview' && stats ? (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                Workspace overview
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Real-time allocation state across {stats.totalEmployees} employee accounts and {stats.totalTasks} published tasks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="self-start sm:self-auto px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              Reset demo workspace
            </button>
          </div>

          {/* Flat Single-Elevation KPI Strip */}
          <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 divide-x divide-slate-200 overflow-hidden">
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Total tasks</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-slate-900">{stats.totalTasks}</p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Available</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-slate-700">{stats.availableTasks}</p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Assigned</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-blue-700">{stats.assignedTasks}</p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">In progress</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-amber-700">{stats.inProgressTasks}</p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Completed</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-emerald-700">{stats.completedTasks}</p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500">Employees</p>
              <p className="mt-2 font-mono-data text-2xl font-semibold text-slate-900">{stats.totalEmployees}</p>
            </div>
          </div>

          {/* Workflow Progress Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-slate-900">Allocation distribution</h2>
              <p className="text-xs text-slate-500 font-mono-data">
                {stats.completionRate}% completed · {stats.overdueTasks} overdue
              </p>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                style={{ width: `${(stats.availableTasks / totalCount) * 100}%` }}
                className="bg-slate-400"
                title={`Available: ${stats.availableTasks}`}
              />
              <div
                style={{ width: `${(stats.selectedTasks / totalCount) * 100}%` }}
                className="bg-blue-600"
                title={`Selected: ${stats.selectedTasks}`}
              />
              <div
                style={{ width: `${(stats.inProgressTasks / totalCount) * 100}%` }}
                className="bg-amber-500"
                title={`In Progress: ${stats.inProgressTasks}`}
              />
              <div
                style={{ width: `${(stats.completedTasks / totalCount) * 100}%` }}
                className="bg-emerald-600"
                title={`Completed: ${stats.completedTasks}`}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
              <span>Available: <strong className="font-mono-data text-slate-900">{stats.availableTasks}</strong></span>
              <span>Selected: <strong className="font-mono-data text-blue-700">{stats.selectedTasks}</strong></span>
              <span>In progress: <strong className="font-mono-data text-amber-700">{stats.inProgressTasks}</strong></span>
              <span>Done: <strong className="font-mono-data text-emerald-700">{stats.completedTasks}</strong></span>
            </div>
          </div>

          {/* Two-Column Overview Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Active &amp; recent tasks</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('tasks')}
                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Manage all tasks
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="text-left font-medium px-6 py-2.5">Task</th>
                      <th className="text-left font-medium px-4 py-2.5">Assignee</th>
                      <th className="text-left font-medium px-4 py-2.5">Status</th>
                      <th className="text-right font-medium px-6 py-2.5">Deadline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tasks.slice(0, 6).map((task) => {
                      const overdue = isOverdue(task.deadline, task.status);
                      return (
                        <tr key={task.taskId} className="hover:bg-slate-50/80">
                          <td className="px-6 py-3">
                            <p className="font-medium text-slate-900">{task.title}</p>
                            <p className="text-xs text-slate-500 font-mono-data">
                              {task.taskId} · {task.category} · {getPriorityLabel(task.priority)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                            {task.assignee ? task.assignee.fullName : 'Unassigned'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`text-xs ${getStatusTextClass(task.status)}`}>
                              {getStatusLabel(task.status)}
                            </span>
                          </td>
                          <td
                            className={`px-6 py-3 text-right font-mono-data text-xs whitespace-nowrap ${
                              overdue ? 'text-red-700 font-semibold' : 'text-slate-600'
                            }`}
                          >
                            {formatShortDate(task.deadline)}
                            {overdue ? ' · Overdue' : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Team workload</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('employees')}
                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  View all
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <button
                    key={emp.userId}
                    type="button"
                    onClick={() => setSelectedEmployee(emp)}
                    className="w-full px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center shrink-0">
                        {getInitials(emp.fullName)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{emp.fullName}</p>
                        <p className="text-xs text-slate-500 truncate">{emp.department}</p>
                      </div>
                    </div>
                    <div className="text-right font-mono-data text-xs text-slate-600 shrink-0">
                      <p className="text-slate-900 font-medium">{emp.counts.totalActive} active</p>
                      <p className="text-slate-500">{emp.counts.completed} done</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {/* ---------- TASK MANAGEMENT TAB ---------- */}
      {!loading && activeTab === 'tasks' ? (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              Task management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Create, edit, reassign, unassign, or reopen completed tasks. Completed tasks remain locked until reopened by an administrator.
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
                  placeholder="Search task ID, title, or assignee"
                  className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
                aria-label="Filter by priority"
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

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredTasks.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <p className="text-sm font-medium text-slate-900">No tasks match these filters</p>
                <p className="mt-1 text-sm text-slate-500">
                  Adjust the search term or status filter, or publish a new task.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setPriorityFilter('ALL');
                  }}
                  className="mt-4 px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="text-left font-medium px-5 py-3">ID</th>
                      <th className="text-left font-medium px-4 py-3">Title &amp; Team Area</th>
                      <th className="text-left font-medium px-4 py-3">Priority</th>
                      <th className="text-left font-medium px-4 py-3">Status</th>
                      <th className="text-left font-medium px-4 py-3">Assigned To</th>
                      <th className="text-left font-medium px-4 py-3">Deadline</th>
                      <th className="text-right font-medium px-5 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTasks.map((task) => {
                      const overdue = isOverdue(task.deadline, task.status);
                      return (
                        <tr key={task.taskId} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-mono-data text-xs font-medium text-slate-700 whitespace-nowrap">
                            {task.taskId}
                          </td>
                          <td className="px-4 py-3.5 max-w-xs">
                            <p className="font-medium text-slate-900 truncate">{task.title}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {task.category} · {task.assignmentHistoryCount} history {task.assignmentHistoryCount === 1 ? 'record' : 'records'}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className={`text-xs ${getPriorityTextClass(task.priority)}`}>
                              {getPriorityLabel(task.priority)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className={`text-xs ${getStatusTextClass(task.status)}`}>
                              {getStatusLabel(task.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                            {task.assignee ? task.assignee.fullName : '—'}
                          </td>
                          <td
                            className={`px-4 py-3.5 font-mono-data text-xs whitespace-nowrap ${
                              overdue ? 'text-red-700 font-semibold' : 'text-slate-600'
                            }`}
                          >
                            {formatShortDate(task.deadline)}
                            {overdue ? ' · Overdue' : ''}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openReassign(task)}
                                title={task.assignee ? 'Reassign task' : 'Assign to employee'}
                                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md"
                              >
                                <UserCheck className="w-4 h-4" />
                              </button>
                              {task.status === 'SELECTED' || task.status === 'IN_PROGRESS' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmUnassign(task);
                                    setUnassignReason('');
                                  }}
                                  title="Retrieve / Unassign task"
                                  className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md"
                                >
                                  <UserMinus className="w-4 h-4" />
                                </button>
                              ) : null}
                              {task.status === 'DONE' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmReopen(task);
                                    setReopenReason('');
                                  }}
                                  title="Reopen completed task"
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => openTaskHistory(task)}
                                title="View assignment history"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                              >
                                <History className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTask(task);
                                  setTaskModalOpen(true);
                                }}
                                title="Edit task"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(task)}
                                title="Delete task"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* ---------- EMPLOYEES TAB ---------- */}
      {!loading && activeTab === 'employees' ? (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              Registered employees
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Monitor active workload, pending selections, and completed task records across all five team accounts.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="text-left font-medium px-6 py-3">Employee</th>
                    <th className="text-left font-medium px-4 py-3">Department</th>
                    <th className="text-right font-medium px-4 py-3">Selected</th>
                    <th className="text-right font-medium px-4 py-3">In Progress</th>
                    <th className="text-right font-medium px-4 py-3">Completed</th>
                    <th className="text-right font-medium px-4 py-3">Total Records</th>
                    <th className="text-right font-medium px-6 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((emp) => (
                    <tr key={emp.userId} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center shrink-0">
                            {getInitials(emp.fullName)}
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">{emp.fullName}</p>
                            <p className="text-xs text-slate-500">
                              {emp.email} · {emp.userId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-slate-800">{emp.department}</p>
                        <p className="text-xs text-slate-500">{emp.jobTitle}</p>
                      </td>
                      <td className="px-4 py-4 text-right font-mono-data text-blue-700 font-medium">
                        {emp.counts.selected}
                      </td>
                      <td className="px-4 py-4 text-right font-mono-data text-amber-700 font-medium">
                        {emp.counts.inProgress}
                      </td>
                      <td className="px-4 py-4 text-right font-mono-data text-emerald-700 font-medium">
                        {emp.counts.completed}
                      </td>
                      <td className="px-4 py-4 text-right font-mono-data text-slate-600">
                        {emp.counts.historyTotal}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedEmployee(emp)}
                          className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                        >
                          Inspect tasks
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* ---------- ASSIGNMENT HISTORY TAB ---------- */}
      {!loading && activeTab === 'history' ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                Assignment history
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Permanent audit trail of every task selection, status change, unassignment, reassignment, and reopen event.
              </p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={historyTaskFilter}
                onChange={(e) => setHistoryTaskFilter(e.target.value)}
                placeholder="Filter by task ID or employee"
                className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredHistory.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <p className="text-sm font-medium text-slate-900">No assignment records yet</p>
                <p className="mt-1 text-sm text-slate-500">
                  Assignment history populates automatically whenever an employee selects a task or an admin assigns one.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="text-left font-medium px-5 py-3">Record</th>
                      <th className="text-left font-medium px-4 py-3">Task</th>
                      <th className="text-left font-medium px-4 py-3">Employee</th>
                      <th className="text-left font-medium px-4 py-3">Outcome</th>
                      <th className="text-left font-medium px-4 py-3">Assigned</th>
                      <th className="text-left font-medium px-4 py-3">Completed</th>
                      <th className="text-left font-medium px-5 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHistory.map((row) => (
                      <tr key={row.assignmentId} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono-data text-xs text-slate-600 whitespace-nowrap">
                          {row.assignmentId}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{row.taskTitle}</p>
                          <p className="font-mono-data text-xs text-slate-500">{row.taskId}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700">{row.fullName}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-slate-800">
                          {getAssignmentStatusLabel(row.assignmentStatus)}
                          {row.isActive ? ' · Active' : ''}
                        </td>
                        <td className="px-4 py-3 font-mono-data text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTime(row.assignedAt)}
                        </td>
                        <td className="px-4 py-3 font-mono-data text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTime(row.completedAt)}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600 max-w-xs truncate">
                          {row.notes}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* ---------- CONCURRENCY CHECK TAB ---------- */}
      {!loading && activeTab === 'concurrency' ? (
        <div className="space-y-6 max-w-3xl">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              Simultaneous claim check
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Dispatches two parallel task selection requests through the server transaction lock to verify that only one employee can claim a task at a time.
            </p>
          </div>

          <form
            onSubmit={handleRunRaceTest}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div>
              <label htmlFor="race-task" className="block text-sm font-medium text-slate-800 mb-1.5">
                Target task
              </label>
              <select
                id="race-task"
                value={raceTaskId}
                onChange={(e) => setRaceTaskId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {tasks.map((t) => (
                  <option key={t.taskId} value={t.taskId}>
                    {t.taskId} — {t.title} ({getStatusLabel(t.status)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="race-emp-a" className="block text-sm font-medium text-slate-800 mb-1.5">
                  First employee
                </label>
                <select
                  id="race-emp-a"
                  value={raceEmpA}
                  onChange={(e) => setRaceEmpA(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {employees.map((emp) => (
                    <option key={emp.userId} value={emp.userId}>
                      {emp.fullName} ({emp.username})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="race-emp-b" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Second employee
                </label>
                <select
                  id="race-emp-b"
                  value={raceEmpB}
                  onChange={(e) => setRaceEmpB(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {employees.map((emp) => (
                    <option key={emp.userId} value={emp.userId}>
                      {emp.fullName} ({emp.username})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-500">
                Both requests invoke the atomic claim transaction simultaneously via <span className="font-mono-data">Promise.allSettled</span>.
              </p>
              <button
                type="submit"
                disabled={raceRunning || !raceTaskId || raceEmpA === raceEmpB}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-lg whitespace-nowrap"
              >
                {raceRunning ? 'Running test...' : 'Run simultaneous claim'}
              </button>
            </div>
          </form>

          {raceResult ? (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Results for {raceResult.taskId}
                </h2>
              </div>
              {raceResult.results.map((r) => (
                <div key={r.employeeId} className="px-6 py-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    {r.status === 'SUCCEEDED' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {r.fullName} · {r.status === 'SUCCEEDED' ? 'Assigned' : 'Blocked duplicate'}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-600">{r.message}</p>
                    </div>
                  </div>
                  <span
                    className={`font-mono-data text-xs font-semibold shrink-0 ${
                      r.httpStatus === 200 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    HTTP {r.httpStatus}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ---------- MODALS ---------- */}
      <TaskFormModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        editingTask={editingTask}
        onSave={handleSaveTask}
      />

      <Modal
        open={Boolean(reassignTarget)}
        onClose={() => setReassignTarget(null)}
        title={reassignTarget ? `Assign ${reassignTarget.taskId}` : 'Assign task'}
        subtitle={
          reassignTarget?.assignee
            ? `Currently held by ${reassignTarget.assignee.fullName}. Previous assignment record will be preserved.`
            : 'Choose an employee to receive exclusive ownership of this task.'
        }
      >
        <form onSubmit={handleConfirmReassign} className="space-y-4">
          <div>
            <label htmlFor="reassign-emp" className="block text-sm font-medium text-slate-800 mb-1.5">
              Employee
            </label>
            <select
              id="reassign-emp"
              value={reassignUserId}
              onChange={(e) => setReassignUserId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {employees.map((emp) => (
                <option key={emp.userId} value={emp.userId}>
                  {emp.fullName} — {emp.counts.totalActive} active
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="reassign-reason" className="block text-sm font-medium text-slate-800 mb-1.5">
              Note (optional)
            </label>
            <input
              id="reassign-reason"
              type="text"
              value={reassignReason}
              onChange={(e) => setReassignReason(e.target.value)}
              placeholder="e.g. Rebalanced sprint workload"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReassignTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionBusy}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {actionBusy ? 'Saving...' : 'Confirm assignment'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmUnassign)}
        onClose={() => setConfirmUnassign(null)}
        title={confirmUnassign ? `Unassign ${confirmUnassign.taskId}` : 'Unassign task'}
        subtitle="The task will return to the Available pool and the current record will be archived."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Retrieving <strong>{confirmUnassign?.title}</strong> from{' '}
            <strong>{confirmUnassign?.assignee?.fullName}</strong>.
          </p>
          <div>
            <label htmlFor="unassign-reason" className="block text-sm font-medium text-slate-800 mb-1.5">
              Reason (optional)
            </label>
            <input
              id="unassign-reason"
              type="text"
              value={unassignReason}
              onChange={(e) => setUnassignReason(e.target.value)}
              placeholder="e.g. Employee shifted to urgent incident"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmUnassign(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmUnassign}
              className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg"
            >
              {actionBusy ? 'Retrieving...' : 'Unassign task'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmReopen)}
        onClose={() => setConfirmReopen(null)}
        title={confirmReopen ? `Reopen ${confirmReopen.taskId}` : 'Reopen task'}
        subtitle="Only administrators can reopen completed tasks. Previous completion history remains preserved."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Reopening <strong>{confirmReopen?.title}</strong> makes it Available again for employees to select.
          </p>
          <div>
            <label htmlFor="reopen-reason" className="block text-sm font-medium text-slate-800 mb-1.5">
              Reason (optional)
            </label>
            <input
              id="reopen-reason"
              type="text"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Follow-up verification requested"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmReopen(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmReopen}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {actionBusy ? 'Reopening...' : 'Reopen task'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={confirmDelete ? `Delete ${confirmDelete.taskId}?` : 'Delete task'}
        subtitle="This permanently removes the task and its assignment records."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to delete <strong>{confirmDelete?.title}</strong>?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmDelete}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
            >
              {actionBusy ? 'Deleting...' : 'Delete task'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(selectedEmployee)}
        onClose={() => setSelectedEmployee(null)}
        title={selectedEmployee?.fullName || 'Employee details'}
        subtitle={
          selectedEmployee
            ? `${selectedEmployee.jobTitle} · ${selectedEmployee.department} · ${selectedEmployee.email}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {selectedEmployee ? (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4 border border-slate-200 rounded-lg divide-x divide-slate-200 bg-slate-50">
              <div className="p-3.5 text-center">
                <p className="text-xs text-slate-500">Selected</p>
                <p className="mt-1 font-mono-data text-lg font-semibold text-blue-700">
                  {selectedEmployee.counts.selected}
                </p>
              </div>
              <div className="p-3.5 text-center">
                <p className="text-xs text-slate-500">In progress</p>
                <p className="mt-1 font-mono-data text-lg font-semibold text-amber-700">
                  {selectedEmployee.counts.inProgress}
                </p>
              </div>
              <div className="p-3.5 text-center">
                <p className="text-xs text-slate-500">Completed</p>
                <p className="mt-1 font-mono-data text-lg font-semibold text-emerald-700">
                  {selectedEmployee.counts.completed}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Active tasks</h3>
              {selectedEmployee.currentTasks.length === 0 ? (
                <p className="text-sm text-slate-500">No active tasks assigned.</p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {selectedEmployee.currentTasks.map((t) => (
                    <li key={t.taskId} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{t.title}</p>
                        <p className="text-xs text-slate-500 font-mono-data">
                          {t.taskId} · Due {formatShortDate(t.deadline)}
                        </p>
                      </div>
                      <span className={`text-xs shrink-0 ${getStatusTextClass(t.status)}`}>
                        {getStatusLabel(t.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Completed tasks</h3>
              {selectedEmployee.completedTasks.length === 0 ? (
                <p className="text-sm text-slate-500">No completed tasks yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {selectedEmployee.completedTasks.map((t) => (
                    <li key={t.taskId} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{t.title}</p>
                        <p className="text-xs text-slate-500 font-mono-data">
                          {t.taskId} · Completed {formatDateTime(t.activeAssignment?.completedAt)}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-emerald-700 shrink-0">Done</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(taskHistoryModal)}
        onClose={() => setTaskHistoryModal(null)}
        title={taskHistoryModal ? `History · ${taskHistoryModal.task.taskId}` : 'Task history'}
        subtitle={taskHistoryModal?.task.title}
        maxWidth="max-w-2xl"
      >
        {taskHistoryModal ? (
          taskHistoryModal.records.length === 0 ? (
            <p className="text-sm text-slate-500">No assignment history recorded for this task yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {taskHistoryModal.records.map((r) => (
                <div key={r.assignmentId} className="px-4 py-3.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium text-slate-900">
                      {r.fullName} · {getAssignmentStatusLabel(r.assignmentStatus)}
                    </p>
                    <span className="font-mono-data text-xs text-slate-500">{r.assignmentId}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 font-mono-data">
                    Assigned {formatDateTime(r.assignedAt)}
                    {r.startedAt ? ` · Started ${formatDateTime(r.startedAt)}` : ''}
                    {r.completedAt ? ` · Completed ${formatDateTime(r.completedAt)}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{r.notes}</p>
                </div>
              ))}
            </div>
          )
        ) : null}
      </Modal>

      <Modal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Reset demo workspace?"
        subtitle="Restores the initial 10 available tasks (TASK001–TASK010) and clears all task assignments."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Use this when starting a fresh walkthrough or repeating concurrent task-selection testing.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleResetWorkspace}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              {actionBusy ? 'Resetting...' : 'Reset workspace'}
            </button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
