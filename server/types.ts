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

export interface UserEntity {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  department: string;
  jobTitle: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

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

export interface TaskEntity {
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
}

export interface TaskAssignmentEntity {
  assignmentId: string;
  taskId: string;
  userId: string;
  assignedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  endedAt: string | null;
  assignmentStatus: AssignmentStatus;
  isActive: boolean;
  notes: string;
}

export interface PasswordResetEntity {
  tokenId: string;
  userId: string;
  codeHash: string;
  expiresAt: string;
  used: boolean;
}

export interface WorkspaceDatabase {
  nextTaskNumber: number;
  nextAssignmentNumber: number;
  users: UserEntity[];
  tasks: TaskEntity[];
  assignments: TaskAssignmentEntity[];
  passwordResets: PasswordResetEntity[];
}

export interface TaskDTO extends TaskEntity {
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
