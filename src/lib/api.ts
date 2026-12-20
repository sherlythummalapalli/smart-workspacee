import type {
  AssignmentHistoryDTO,
  DashboardStatsDTO,
  DirectoryUser,
  EmployeeSummaryDTO,
  EmployeeTasksPayload,
  PublicUser,
  RaceSimulationResult,
  TaskDTO,
  TaskPriority,
} from '../types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Held strictly in JS memory — never persisted to localStorage or sessionStorage.
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<{ data: T; message?: string }> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  let payload: {
    success?: boolean;
    data?: T;
    message?: string;
    error?: { code?: string; message?: string; details?: Record<string, unknown> };
  } = {};

  try {
    payload = await response.json();
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Unable to read response from server.');
  }

  if (!response.ok || payload.success === false) {
    throw new ApiError(
      response.status,
      payload.error?.code || 'REQUEST_FAILED',
      payload.error?.message || 'Request failed. Please try again.',
      payload.error?.details
    );
  }

  return {
    data: payload.data as T,
    message: payload.message,
  };
}

// ---------- Auth ----------

export async function apiLogin(identifier: string, password: string) {
  return request<{ token: string; user: PublicUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export async function apiLogout() {
  return request<{ message: string }>('/api/auth/logout', { method: 'POST' });
}

export async function apiGetDirectory() {
  return request<DirectoryUser[]>('/api/auth/directory');
}

export async function apiForgotPassword(identifier: string) {
  return request<{ message: string; expiresInMinutes: number; demoVerificationCode?: string }>(
    '/api/auth/forgot-password',
    {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }
  );
}

export async function apiResetPassword(identifier: string, code: string, newPassword: string) {
  return request<{ message: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ identifier, code, newPassword }),
  });
}

// ---------- Employee ----------

export async function apiGetEmployeeTasks() {
  return request<EmployeeTasksPayload>('/api/employee/tasks');
}

export async function apiSelectTask(taskId: string) {
  return request<TaskDTO>(`/api/tasks/${encodeURIComponent(taskId)}/select`, {
    method: 'POST',
  });
}

export async function apiUpdateTaskStatus(taskId: string, status: 'IN_PROGRESS' | 'DONE') {
  return request<TaskDTO>(`/api/tasks/${encodeURIComponent(taskId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// ---------- Admin ----------

export async function apiGetAdminStats() {
  return request<DashboardStatsDTO>('/api/admin/stats');
}

export async function apiGetAdminTasks() {
  return request<TaskDTO[]>('/api/admin/tasks');
}

export async function apiCreateTask(input: {
  title: string;
  description: string;
  priority: TaskPriority;
  deadline: string;
  category: string;
}) {
  return request<TaskDTO>('/api/admin/tasks', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function apiUpdateTask(
  taskId: string,
  input: {
    title?: string;
    description?: string;
    priority?: TaskPriority;
    deadline?: string;
    category?: string;
  }
) {
  return request<TaskDTO>(`/api/admin/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function apiDeleteTask(taskId: string) {
  return request<{ taskId: string }>(`/api/admin/tasks/${encodeURIComponent(taskId)}`, {
    method: 'DELETE',
  });
}

export async function apiUnassignTask(taskId: string, reason?: string) {
  return request<TaskDTO>(`/api/admin/tasks/${encodeURIComponent(taskId)}/unassign`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function apiReopenTask(taskId: string, reason?: string) {
  return request<TaskDTO>(`/api/admin/tasks/${encodeURIComponent(taskId)}/reopen`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function apiReassignTask(taskId: string, userId: string, reason?: string) {
  return request<TaskDTO>(`/api/admin/tasks/${encodeURIComponent(taskId)}/reassign`, {
    method: 'POST',
    body: JSON.stringify({ userId, reason }),
  });
}

export async function apiGetAdminEmployees() {
  return request<EmployeeSummaryDTO[]>('/api/admin/employees');
}

export async function apiGetAdminHistory(taskId?: string) {
  const qs = taskId ? `?taskId=${encodeURIComponent(taskId)}` : '';
  return request<AssignmentHistoryDTO[]>(`/api/admin/history${qs}`);
}

export async function apiSimulateRace(taskId: string, firstEmployeeId: string, secondEmployeeId: string) {
  return request<RaceSimulationResult>('/api/admin/simulate-race', {
    method: 'POST',
    body: JSON.stringify({ taskId, firstEmployeeId, secondEmployeeId }),
  });
}

export async function apiResetWorkspace() {
  return request<{
    stats: DashboardStatsDTO;
    tasks: TaskDTO[];
    employees: EmployeeSummaryDTO[];
  }>('/api/admin/reset-workspace', { method: 'POST' });
}
