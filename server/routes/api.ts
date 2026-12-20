import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  confirmPasswordReset,
  getCurrentUser,
  getDirectoryOverview,
  login,
  requestPasswordReset,
} from '../services/authService.ts';
import { getAllEmployeeSummaries, getEmployeeSummaryById } from '../services/employeeService.ts';
import {
  adminReassignTask,
  adminReopenTask,
  adminUnassignTask,
  claimTask,
  createTask,
  deleteTask,
  getAllTasks,
  getAssignmentHistory,
  getAvailableTasks,
  getDashboardStats,
  getEmployeeTasks,
  simulateConcurrentClaim,
  updateEmployeeTaskStatus,
  updateTask,
} from '../services/taskService.ts';
import { requireAuth, requireRole } from '../security/middleware.ts';
import { resetDatabaseToSeed } from '../store/database.ts';
import { ValidationError } from '../security/errors.ts';

export const apiRouter = Router();

function asyncHandler(
  handler: (req: Request, res: Response) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

// ---------- Public Auth Routes ----------

apiRouter.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    const { identifier, password } = req.body ?? {};
    const result = await login(identifier, password);
    res.status(200).json({ success: true, data: result });
  })
);

apiRouter.post(
  '/auth/forgot-password',
  asyncHandler(async (req, res) => {
    const { identifier } = req.body ?? {};
    const result = await requestPasswordReset(identifier);
    res.status(200).json({ success: true, data: result });
  })
);

apiRouter.post(
  '/auth/reset-password',
  asyncHandler(async (req, res) => {
    const { identifier, code, newPassword } = req.body ?? {};
    const result = await confirmPasswordReset(identifier, code, newPassword);
    res.status(200).json({ success: true, data: result });
  })
);

apiRouter.get(
  '/auth/directory',
  asyncHandler(async (_req, res) => {
    const users = await getDirectoryOverview();
    res.status(200).json({ success: true, data: users });
  })
);

// ---------- Authenticated Common Routes ----------

apiRouter.get(
  '/auth/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await getCurrentUser(req.user!.userId);
    res.status(200).json({ success: true, data: user });
  })
);

apiRouter.post(
  '/auth/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    console.log(`[AUTH] Logout user=${req.user!.username}`);
    res.status(200).json({ success: true, data: { message: 'Signed out successfully.' } });
  })
);

// ---------- Employee Routes ----------

apiRouter.get(
  '/tasks/available',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const tasks = await getAvailableTasks();
    res.status(200).json({ success: true, data: tasks });
  })
);

apiRouter.get(
  '/employee/tasks',
  requireAuth,
  requireRole('EMPLOYEE'),
  asyncHandler(async (req, res) => {
    const payload = await getEmployeeTasks(req.user!.userId);
    res.status(200).json({ success: true, data: payload });
  })
);

apiRouter.post(
  '/tasks/:taskId/select',
  requireAuth,
  requireRole('EMPLOYEE'),
  asyncHandler(async (req, res) => {
    const taskId = String(req.params.taskId).trim().toUpperCase();
    const task = await claimTask(taskId, req.user!);
    res.status(200).json({
      success: true,
      data: task,
      message: `Task ${task.taskId} has been assigned to you.`,
    });
  })
);

apiRouter.patch(
  '/tasks/:taskId/status',
  requireAuth,
  requireRole('EMPLOYEE'),
  asyncHandler(async (req, res) => {
    const taskId = String(req.params.taskId).trim().toUpperCase();
    const { status } = req.body ?? {};
    const task = await updateEmployeeTaskStatus(taskId, req.user!, status);
    res.status(200).json({
      success: true,
      data: task,
      message:
        task.status === 'DONE'
          ? `Task ${task.taskId} marked as Done and preserved in your completion history.`
          : `Task ${task.taskId} moved to In Progress.`,
    });
  })
);

// ---------- Admin Routes (Strictly RBAC Protected) ----------

apiRouter.get(
  '/admin/stats',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const stats = await getDashboardStats();
    res.status(200).json({ success: true, data: stats });
  })
);

apiRouter.get(
  '/admin/tasks',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const tasks = await getAllTasks();
    res.status(200).json({ success: true, data: tasks });
  })
);

apiRouter.post(
  '/admin/tasks',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const task = await createTask(req.user!, (req.body ?? {}) as Record<string, unknown>);
    res.status(201).json({
      success: true,
      data: task,
      message: `Published new task ${task.taskId}.`,
    });
  })
);

apiRouter.put(
  '/admin/tasks/:taskId',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const taskId = String(req.params.taskId).trim().toUpperCase();
    const task = await updateTask(taskId, (req.body ?? {}) as Record<string, unknown>);
    res.status(200).json({
      success: true,
      data: task,
      message: `Updated ${task.taskId}.`,
    });
  })
);

apiRouter.delete(
  '/admin/tasks/:taskId',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const taskId = String(req.params.taskId).trim().toUpperCase();
    await deleteTask(taskId);
    res.status(200).json({
      success: true,
      data: { taskId },
      message: `Deleted ${taskId}.`,
    });
  })
);

apiRouter.post(
  '/admin/tasks/:taskId/unassign',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const taskId = String(req.params.taskId).trim().toUpperCase();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const task = await adminUnassignTask(taskId, req.user!, reason);
    res.status(200).json({
      success: true,
      data: task,
      message: `${task.taskId} unassigned and returned to the Available pool.`,
    });
  })
);

apiRouter.post(
  '/admin/tasks/:taskId/reopen',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const taskId = String(req.params.taskId).trim().toUpperCase();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const task = await adminReopenTask(taskId, req.user!, reason);
    res.status(200).json({
      success: true,
      data: task,
      message: `${task.taskId} reopened and returned to Available tasks.`,
    });
  })
);

apiRouter.post(
  '/admin/tasks/:taskId/reassign',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const taskId = String(req.params.taskId).trim().toUpperCase();
    const { userId, reason } = req.body ?? {};
    const task = await adminReassignTask(
      taskId,
      userId,
      req.user!,
      typeof reason === 'string' ? reason : undefined
    );
    res.status(200).json({
      success: true,
      data: task,
      message: `${task.taskId} assigned to ${task.assignee?.fullName || 'employee'}.`,
    });
  })
);

apiRouter.get(
  '/admin/employees',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const employees = await getAllEmployeeSummaries();
    res.status(200).json({ success: true, data: employees });
  })
);

apiRouter.get(
  '/admin/employees/:userId',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const summary = await getEmployeeSummaryById(String(req.params.userId));
    res.status(200).json({ success: true, data: summary });
  })
);

apiRouter.get(
  '/admin/history',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const taskId = typeof req.query.taskId === 'string' ? req.query.taskId.trim().toUpperCase() : undefined;
    const history = await getAssignmentHistory(taskId);
    res.status(200).json({ success: true, data: history });
  })
);

apiRouter.post(
  '/admin/simulate-race',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const { taskId, firstEmployeeId, secondEmployeeId } = req.body ?? {};
    if (typeof taskId !== 'string' || typeof firstEmployeeId !== 'string' || typeof secondEmployeeId !== 'string') {
      throw new ValidationError('Provide taskId, firstEmployeeId, and secondEmployeeId.');
    }
    const result = await simulateConcurrentClaim(
      taskId.trim().toUpperCase(),
      firstEmployeeId.trim(),
      secondEmployeeId.trim()
    );
    res.status(200).json({ success: true, data: result });
  })
);

apiRouter.post(
  '/admin/reset-workspace',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    await resetDatabaseToSeed();
    const [stats, tasks, employees] = await Promise.all([
      getDashboardStats(),
      getAllTasks(),
      getAllEmployeeSummaries(),
    ]);
    res.status(200).json({
      success: true,
      data: { stats, tasks, employees },
      message: 'Workspace reset to initial 10 available tasks and 5 employees.',
    });
  })
);
