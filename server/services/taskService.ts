import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../security/errors.ts';
import { withReadOnly, withTransaction } from '../store/database.ts';
import type {
  AssignmentHistoryDTO,
  DashboardStatsDTO,
  PublicUser,
  TaskDTO,
  TaskPriority,
  TaskStatus,
  WorkspaceDatabase,
} from '../types.ts';

const ALLOWED_PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const ALLOWED_CATEGORIES = [
  'Backend',
  'Frontend',
  'Security',
  'Design',
  'QA',
  'DevOps',
  'Analytics',
  'Operations',
];

function formatTaskId(num: number): string {
  return `TASK${String(num).padStart(3, '0')}`;
}

function formatAssignmentId(num: number): string {
  return `ASN${String(num).padStart(4, '0')}`;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}

export function buildTaskDTO(db: WorkspaceDatabase, taskId: string): TaskDTO | null {
  const task = db.tasks.find((t) => t.taskId === taskId);
  if (!task) return null;

  const active = db.assignments.find((a) => a.taskId === task.taskId && a.isActive);
  const assigneeUser = active ? db.users.find((u) => u.userId === active.userId) : undefined;
  const historyCount = db.assignments.filter((a) => a.taskId === task.taskId).length;

  return {
    ...task,
    assignee: assigneeUser
      ? {
          userId: assigneeUser.userId,
          username: assigneeUser.username,
          fullName: assigneeUser.fullName,
          email: assigneeUser.email,
          department: assigneeUser.department,
        }
      : null,
    activeAssignment: active
      ? {
          assignmentId: active.assignmentId,
          assignedAt: active.assignedAt,
          startedAt: active.startedAt,
          completedAt: active.completedAt,
          assignmentStatus: active.assignmentStatus,
        }
      : null,
    assignmentHistoryCount: historyCount,
  };
}

function sortTasks(tasks: TaskDTO[]): TaskDTO[] {
  return tasks.sort((a, b) => a.taskId.localeCompare(b.taskId));
}

export function isTaskOverdue(task: Pick<TaskDTO, 'deadline' | 'status'>): boolean {
  if (task.status === 'DONE') return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.deadline < today;
}

export async function getAllTasks(): Promise<TaskDTO[]> {
  return withReadOnly((db) =>
    sortTasks(
      db.tasks
        .map((t) => buildTaskDTO(db, t.taskId))
        .filter((t): t is TaskDTO => t !== null)
    )
  );
}

export async function getAvailableTasks(): Promise<TaskDTO[]> {
  return withReadOnly((db) =>
    sortTasks(
      db.tasks
        .filter((t) => t.status === 'AVAILABLE')
        .map((t) => buildTaskDTO(db, t.taskId))
        .filter((t): t is TaskDTO => t !== null)
    )
  );
}

export async function getEmployeeTasks(userId: string): Promise<{
  all: TaskDTO[];
  available: TaskDTO[];
  selected: TaskDTO[];
  inProgress: TaskDTO[];
  completed: TaskDTO[];
  history: AssignmentHistoryDTO[];
}> {
  return withReadOnly((db) => {
    const allDTOs = sortTasks(
      db.tasks
        .map((t) => buildTaskDTO(db, t.taskId))
        .filter((t): t is TaskDTO => t !== null)
    );

    const available = allDTOs.filter((t) => t.status === 'AVAILABLE');
    const selected = allDTOs.filter((t) => t.status === 'SELECTED' && t.assignee?.userId === userId);
    const inProgress = allDTOs.filter((t) => t.status === 'IN_PROGRESS' && t.assignee?.userId === userId);
    const completed = allDTOs.filter((t) => t.status === 'DONE' && t.assignee?.userId === userId);

    const history = db.assignments
      .filter((a) => a.userId === userId)
      .map((a) => {
        const task = db.tasks.find((t) => t.taskId === a.taskId);
        const user = db.users.find((u) => u.userId === a.userId);
        return {
          assignmentId: a.assignmentId,
          taskId: a.taskId,
          taskTitle: task?.title || a.taskId,
          userId: a.userId,
          username: user?.username || a.userId,
          fullName: user?.fullName || 'Unknown Employee',
          department: user?.department || '',
          assignedAt: a.assignedAt,
          startedAt: a.startedAt,
          completedAt: a.completedAt,
          endedAt: a.endedAt,
          assignmentStatus: a.assignmentStatus,
          isActive: a.isActive,
          notes: a.notes,
        };
      })
      .sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));

    return { all: allDTOs, available, selected, inProgress, completed, history };
  });
}

export async function getDashboardStats(): Promise<DashboardStatsDTO> {
  return withReadOnly((db) => {
    const totalTasks = db.tasks.length;
    const availableTasks = db.tasks.filter((t) => t.status === 'AVAILABLE').length;
    const selectedTasks = db.tasks.filter((t) => t.status === 'SELECTED').length;
    const inProgressTasks = db.tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const completedTasks = db.tasks.filter((t) => t.status === 'DONE').length;
    const assignedTasks = selectedTasks + inProgressTasks;
    const totalEmployees = db.users.filter((u) => u.role === 'EMPLOYEE').length;
    const overdueTasks = db.tasks.filter((t) => isTaskOverdue(t)).length;
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      totalTasks,
      availableTasks,
      assignedTasks,
      selectedTasks,
      inProgressTasks,
      completedTasks,
      totalEmployees,
      overdueTasks,
      completionRate,
    };
  });
}

function validateTaskInput(input: Record<string, unknown>, isCreate: boolean): {
  title?: string;
  description?: string;
  priority?: TaskPriority;
  deadline?: string;
  category?: string;
} {
  const result: {
    title?: string;
    description?: string;
    priority?: TaskPriority;
    deadline?: string;
    category?: string;
  } = {};

  if (isCreate || input.title !== undefined) {
    if (typeof input.title !== 'string' || input.title.trim().length < 3) {
      throw new ValidationError('Task title must be at least 3 characters long.');
    }
    if (input.title.trim().length > 100) {
      throw new ValidationError('Task title must be 100 characters or fewer.');
    }
    result.title = input.title.trim();
  }

  if (isCreate || input.description !== undefined) {
    if (typeof input.description !== 'string' || input.description.trim().length < 10) {
      throw new ValidationError('Task description must be at least 10 characters long.');
    }
    if (input.description.trim().length > 800) {
      throw new ValidationError('Task description must be 800 characters or fewer.');
    }
    result.description = input.description.trim();
  }

  if (isCreate || input.priority !== undefined) {
    if (typeof input.priority !== 'string' || !ALLOWED_PRIORITIES.includes(input.priority as TaskPriority)) {
      throw new ValidationError(`Priority must be one of: ${ALLOWED_PRIORITIES.join(', ')}.`);
    }
    result.priority = input.priority as TaskPriority;
  }

  if (isCreate || input.deadline !== undefined) {
    if (typeof input.deadline !== 'string' || !isValidIsoDate(input.deadline)) {
      throw new ValidationError('Deadline must be a valid date in YYYY-MM-DD format.');
    }
    result.deadline = input.deadline;
  }

  if (input.category !== undefined) {
    if (typeof input.category !== 'string' || !ALLOWED_CATEGORIES.includes(input.category)) {
      result.category = 'Operations';
    } else {
      result.category = input.category;
    }
  } else if (isCreate) {
    result.category = 'Operations';
  }

  return result;
}

export async function createTask(admin: PublicUser, rawInput: Record<string, unknown>): Promise<TaskDTO> {
  const valid = validateTaskInput(rawInput, true);

  return withTransaction((db) => {
    const now = new Date().toISOString();
    const taskId = formatTaskId(db.nextTaskNumber);
    db.nextTaskNumber += 1;

    db.tasks.push({
      taskId,
      title: valid.title!,
      description: valid.description!,
      priority: valid.priority!,
      deadline: valid.deadline!,
      category: valid.category || 'Operations',
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: admin.userId,
      version: 1,
    });

    console.log(`[TASK] Created ${taskId} by admin=${admin.username}`);
    return buildTaskDTO(db, taskId)!;
  });
}

export async function updateTask(taskId: string, rawInput: Record<string, unknown>): Promise<TaskDTO> {
  const valid = validateTaskInput(rawInput, false);

  return withTransaction((db) => {
    const task = db.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }
    if (valid.title !== undefined) task.title = valid.title;
    if (valid.description !== undefined) task.description = valid.description;
    if (valid.priority !== undefined) task.priority = valid.priority;
    if (valid.deadline !== undefined) task.deadline = valid.deadline;
    if (valid.category !== undefined) task.category = valid.category;
    task.updatedAt = new Date().toISOString();
    task.version += 1;
    console.log(`[TASK] Updated ${taskId}`);
    return buildTaskDTO(db, taskId)!;
  });
}

export async function deleteTask(taskId: string): Promise<void> {
  return withTransaction((db) => {
    const index = db.tasks.findIndex((t) => t.taskId === taskId);
    if (index === -1) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }
    db.tasks.splice(index, 1);
    db.assignments = db.assignments.filter((a) => a.taskId !== taskId);
    console.log(`[TASK] Deleted ${taskId}`);
  });
}

/**
 * Atomically claims an available task for an employee.
 * Protected by the transaction mutex to prevent double-booking during concurrent requests.
 */
export async function claimTask(taskId: string, employee: PublicUser): Promise<TaskDTO> {
  return withTransaction((db) => {
    const task = db.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }

    const activeAssignment = db.assignments.find((a) => a.taskId === taskId && a.isActive);
    const otherAvailable = sortTasks(
      db.tasks
        .filter((t) => t.status === 'AVAILABLE' && t.taskId !== taskId)
        .map((t) => buildTaskDTO(db, t.taskId))
        .filter((t): t is TaskDTO => t !== null)
    );

    if (task.status !== 'AVAILABLE' || activeAssignment) {
      const owner = activeAssignment ? db.users.find((u) => u.userId === activeAssignment.userId) : undefined;
      const ownerName = owner ? owner.fullName : 'another employee';
      const statusReason =
        task.status === 'DONE'
          ? owner?.userId === employee.userId
            ? `You have already completed ${task.taskId}. Only an Admin can reopen completed tasks.`
            : `This task has already been completed by ${ownerName}. Only an Admin can reopen completed tasks.`
          : owner?.userId === employee.userId
          ? `This task (${task.taskId}) is already assigned to your account.`
          : `This task has already been selected by ${ownerName}. Please select another task.`;

      console.warn(`[CLAIM CONFLICT] task=${taskId} requester=${employee.username} owner=${owner?.username || 'none'}`);
      throw new ConflictError(statusReason, {
        taskId: task.taskId,
        assignedTo: ownerName,
        taskStatus: task.status,
        availableTasks: otherAvailable.slice(0, 6),
      });
    }

    const now = new Date().toISOString();
    const assignmentId = formatAssignmentId(db.nextAssignmentNumber);
    db.nextAssignmentNumber += 1;

    task.status = 'SELECTED';
    task.updatedAt = now;
    task.version += 1;

    db.assignments.push({
      assignmentId,
      taskId: task.taskId,
      userId: employee.userId,
      assignedAt: now,
      startedAt: null,
      completedAt: null,
      endedAt: null,
      assignmentStatus: 'SELECTED',
      isActive: true,
      notes: `Selected by ${employee.fullName}.`,
    });

    console.log(`[CLAIM SUCCESS] task=${taskId} assignment=${assignmentId} employee=${employee.username}`);
    return buildTaskDTO(db, taskId)!;
  });
}

/**
 * Enforces workflow transitions for employees:
 * SELECTED -> IN_PROGRESS -> DONE
 */
export async function updateEmployeeTaskStatus(
  taskId: string,
  employee: PublicUser,
  nextStatus: unknown
): Promise<TaskDTO> {
  if (nextStatus !== 'IN_PROGRESS' && nextStatus !== 'DONE') {
    throw new ValidationError('Employees can only move tasks to IN_PROGRESS or DONE.');
  }

  return withTransaction((db) => {
    const task = db.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }
    const active = db.assignments.find((a) => a.taskId === taskId && a.isActive);
    if (!active || active.userId !== employee.userId) {
      throw new ForbiddenError('You can only update progress on tasks currently assigned to your account.');
    }

    if (task.status === 'DONE') {
      throw new ConflictError('Completed tasks are locked and cannot be changed. Only an Admin can reopen them.');
    }

    if (nextStatus === 'IN_PROGRESS' && task.status !== 'SELECTED') {
      throw new ConflictError('Only tasks in Selected status can be moved to In Progress.');
    }

    if (nextStatus === 'DONE' && task.status !== 'IN_PROGRESS' && task.status !== 'SELECTED') {
      throw new ConflictError('Task must be selected or in progress before marking it as Done.');
    }

    const now = new Date().toISOString();
    if (nextStatus === 'IN_PROGRESS') {
      task.status = 'IN_PROGRESS';
      task.updatedAt = now;
      task.version += 1;
      active.startedAt = active.startedAt || now;
      active.assignmentStatus = 'IN_PROGRESS';
      active.notes = `Work started by ${employee.fullName}.`;
    } else {
      task.status = 'DONE';
      task.updatedAt = now;
      task.version += 1;
      active.startedAt = active.startedAt || now;
      active.completedAt = now;
      active.assignmentStatus = 'COMPLETED';
      active.notes = `Completed by ${employee.fullName}.`;
    }

    console.log(`[STATUS] task=${taskId} -> ${nextStatus} by employee=${employee.username}`);
    return buildTaskDTO(db, taskId)!;
  });
}

export async function adminUnassignTask(taskId: string, admin: PublicUser, reason?: string): Promise<TaskDTO> {
  return withTransaction((db) => {
    const task = db.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }
    const active = db.assignments.find((a) => a.taskId === taskId && a.isActive);
    if (!active) {
      throw new ConflictError(`Task ${taskId} is not currently assigned to any employee.`);
    }
    const now = new Date().toISOString();
    active.isActive = false;
    active.endedAt = now;
    active.assignmentStatus = 'UNASSIGNED';
    active.notes = reason?.trim()
      ? `Unassigned by ${admin.fullName}: ${reason.trim()}`
      : `Retrieved and unassigned by ${admin.fullName}.`;

    task.status = 'AVAILABLE';
    task.updatedAt = now;
    task.version += 1;

    console.log(`[ADMIN] Unassigned task=${taskId} by admin=${admin.username}`);
    return buildTaskDTO(db, taskId)!;
  });
}

export async function adminReopenTask(taskId: string, admin: PublicUser, reason?: string): Promise<TaskDTO> {
  return withTransaction((db) => {
    const task = db.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }
    if (task.status !== 'DONE') {
      throw new ConflictError('Only completed tasks can be reopened.');
    }

    const now = new Date().toISOString();
    const active = db.assignments.find((a) => a.taskId === taskId && a.isActive);
    if (active) {
      active.isActive = false;
      active.endedAt = now;
      active.assignmentStatus = 'REOPENED';
      active.notes = reason?.trim()
        ? `Reopened by ${admin.fullName}: ${reason.trim()}`
        : `Completed task reopened by ${admin.fullName} and returned to Available pool.`;
    }

    task.status = 'AVAILABLE';
    task.updatedAt = now;
    task.version += 1;

    console.log(`[ADMIN] Reopened task=${taskId} by admin=${admin.username}`);
    return buildTaskDTO(db, taskId)!;
  });
}

export async function adminReassignTask(
  taskId: string,
  targetUserId: unknown,
  admin: PublicUser,
  reason?: string
): Promise<TaskDTO> {
  if (typeof targetUserId !== 'string' || !targetUserId.trim()) {
    throw new ValidationError('Target employee is required.');
  }

  return withTransaction((db) => {
    const task = db.tasks.find((t) => t.taskId === taskId);
    if (!task) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }
    const targetUser = db.users.find((u) => u.userId === targetUserId && u.role === 'EMPLOYEE');
    if (!targetUser) {
      throw new NotFoundError('Selected employee account was not found.');
    }

    const active = db.assignments.find((a) => a.taskId === taskId && a.isActive);
    if (active && active.userId === targetUser.userId && task.status !== 'DONE') {
      throw new ConflictError(`Task ${taskId} is already assigned to ${targetUser.fullName}.`);
    }

    const now = new Date().toISOString();
    if (active) {
      active.isActive = false;
      active.endedAt = now;
      active.assignmentStatus = task.status === 'DONE' ? 'REOPENED' : 'REASSIGNED';
      active.notes = reason?.trim()
        ? `Reassigned to ${targetUser.fullName} by ${admin.fullName}: ${reason.trim()}`
        : `Reassigned to ${targetUser.fullName} by ${admin.fullName}.`;
    }

    const assignmentId = formatAssignmentId(db.nextAssignmentNumber);
    db.nextAssignmentNumber += 1;

    db.assignments.push({
      assignmentId,
      taskId: task.taskId,
      userId: targetUser.userId,
      assignedAt: now,
      startedAt: null,
      completedAt: null,
      endedAt: null,
      assignmentStatus: 'SELECTED',
      isActive: true,
      notes: reason?.trim()
        ? `Assigned by ${admin.fullName}: ${reason.trim()}`
        : `Assigned by ${admin.fullName}.`,
    });

    task.status = 'SELECTED';
    task.updatedAt = now;
    task.version += 1;

    console.log(`[ADMIN] Reassigned task=${taskId} to=${targetUser.username} by admin=${admin.username}`);
    return buildTaskDTO(db, taskId)!;
  });
}

export async function getAssignmentHistory(taskId?: string): Promise<AssignmentHistoryDTO[]> {
  return withReadOnly((db) => {
    const filtered = taskId ? db.assignments.filter((a) => a.taskId === taskId) : db.assignments;
    return filtered
      .map((a) => {
        const task = db.tasks.find((t) => t.taskId === a.taskId);
        const user = db.users.find((u) => u.userId === a.userId);
        return {
          assignmentId: a.assignmentId,
          taskId: a.taskId,
          taskTitle: task?.title || a.taskId,
          userId: a.userId,
          username: user?.username || a.userId,
          fullName: user?.fullName || 'Unknown Employee',
          department: user?.department || '',
          assignedAt: a.assignedAt,
          startedAt: a.startedAt,
          completedAt: a.completedAt,
          endedAt: a.endedAt,
          assignmentStatus: a.assignmentStatus,
          isActive: a.isActive,
          notes: a.notes,
        };
      })
      .sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));
  });
}

/**
 * Runs a live concurrent race simulation using two employees simultaneously
 * invoking claimTask() on the same target task through the real transaction mutex.
 */
export async function simulateConcurrentClaim(
  taskId: string,
  firstEmployeeId: string,
  secondEmployeeId: string
): Promise<{
  taskId: string;
  results: Array<{
    employeeId: string;
    fullName: string;
    status: 'SUCCEEDED' | 'BLOCKED_CONFLICT';
    httpStatus: number;
    message: string;
  }>;
}> {
  if (firstEmployeeId === secondEmployeeId) {
    throw new ValidationError('Select two different employees to simulate a simultaneous claim.');
  }

  const users = await withReadOnly((db) => {
    const u1 = db.users.find((u) => u.userId === firstEmployeeId && u.role === 'EMPLOYEE');
    const u2 = db.users.find((u) => u.userId === secondEmployeeId && u.role === 'EMPLOYEE');
    const task = db.tasks.find((t) => t.taskId === taskId);
    if (!u1 || !u2) {
      throw new NotFoundError('Both employees must be valid registered employee accounts.');
    }
    if (!task) {
      throw new NotFoundError(`Task ${taskId} was not found.`);
    }
    return [u1, u2] as const;
  });

  const [empA, empB] = users;
  const pubA: PublicUser = {
    userId: empA.userId,
    username: empA.username,
    email: empA.email,
    fullName: empA.fullName,
    department: empA.department,
    jobTitle: empA.jobTitle,
    role: empA.role,
    createdAt: empA.createdAt,
  };
  const pubB: PublicUser = {
    userId: empB.userId,
    username: empB.username,
    email: empB.email,
    fullName: empB.fullName,
    department: empB.department,
    jobTitle: empB.jobTitle,
    role: empB.role,
    createdAt: empB.createdAt,
  };

  const settled = await Promise.allSettled([claimTask(taskId, pubA), claimTask(taskId, pubB)]);
  const pairs = [
    { emp: pubA, res: settled[0] },
    { emp: pubB, res: settled[1] },
  ];

  return {
    taskId,
    results: pairs.map(({ emp, res }) => {
      if (res.status === 'fulfilled') {
        return {
          employeeId: emp.userId,
          fullName: emp.fullName,
          status: 'SUCCEEDED',
          httpStatus: 200,
          message: `Lock acquired first. ${taskId} assigned exclusively to ${emp.fullName}.`,
        };
      }
      const err = res.reason;
      return {
        employeeId: emp.userId,
        fullName: emp.fullName,
        status: 'BLOCKED_CONFLICT',
        httpStatus: err instanceof ConflictError ? 409 : 400,
        message: err instanceof Error ? err.message : 'Request rejected by concurrency lock.',
      };
    }),
  };
}
