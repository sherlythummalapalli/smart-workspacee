export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TaskStatus = 'AVAILABLE' | 'SELECTED' | 'IN_PROGRESS' | 'DONE';
export type AssignmentStatus =
  | 'SELECTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'UNASSIGNED'
  | 'REOPENED'
  | 'REASSIGNED';

export interface PublicUser {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  department: string;
  jobTitle: string;
  role: UserRole;
  createdAt: string;
}

export interface DirectoryUser {
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  jobTitle: string;
}

export interface TaskDTO {
  taskId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  deadline: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  category: string;
  version: number;
  assignee: {
    userId: string;
    username: string;
    fullName: string;
    email: string;
    department: string;
  } | null;
  activeAssignment: {
    assignmentId: string;
    assignedAt: string;
    startedAt: string | null;
    completedAt: string | null;
    assignmentStatus: AssignmentStatus;
  } | null;
  assignmentHistoryCount: number;
}

export interface AssignmentHistoryDTO {
  assignmentId: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  username: string;
  fullName: string;
  department: string;
  assignedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  endedAt: string | null;
  assignmentStatus: AssignmentStatus;
  isActive: boolean;
  notes: string;
}

export interface DashboardStatsDTO {
  totalTasks: number;
  availableTasks: number;
  assignedTasks: number;
  selectedTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  totalEmployees: number;
  overdueTasks: number;
  completionRate: number;
}

export interface EmployeeSummaryDTO extends PublicUser {
  counts: {
    totalActive: number;
    selected: number;
    inProgress: number;
    completed: number;
    historyTotal: number;
  };
  currentTasks: TaskDTO[];
  completedTasks: TaskDTO[];
}

export interface EmployeeTasksPayload {
  all: TaskDTO[];
  available: TaskDTO[];
  selected: TaskDTO[];
  inProgress: TaskDTO[];
  completed: TaskDTO[];
  history: AssignmentHistoryDTO[];
}

export interface ConflictPayload {
  taskId: string;
  assignedTo: string;
  taskStatus: TaskStatus;
  availableTasks: TaskDTO[];
}

export interface RaceSimulationResult {
  taskId: string;
  results: Array<{
    employeeId: string;
    fullName: string;
    status: 'SUCCEEDED' | 'BLOCKED_CONFLICT';
    httpStatus: number;
    message: string;
  }>;
}
