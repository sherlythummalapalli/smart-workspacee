import { NotFoundError } from '../security/errors.ts';
import { toPublicUser, withReadOnly } from '../store/database.ts';
import type { EmployeeSummaryDTO, TaskDTO } from '../types.ts';
import { buildTaskDTO } from './taskService.ts';

function mapEmployeeSummary(db: Parameters<typeof buildTaskDTO>[0], userId: string): EmployeeSummaryDTO | null {
  const user = db.users.find((u) => u.userId === userId && u.role === 'EMPLOYEE');
  if (!user) return null;

  const activeTasks = db.tasks
    .map((t) => buildTaskDTO(db, t.taskId))
    .filter((t): t is TaskDTO => t !== null && t.assignee?.userId === user.userId);

  const selected = activeTasks.filter((t) => t.status === 'SELECTED');
  const inProgress = activeTasks.filter((t) => t.status === 'IN_PROGRESS');
  const completed = activeTasks.filter((t) => t.status === 'DONE');
  const historyTotal = db.assignments.filter((a) => a.userId === user.userId).length;

  return {
    ...toPublicUser(user),
    counts: {
      totalActive: selected.length + inProgress.length,
      selected: selected.length,
      inProgress: inProgress.length,
      completed: completed.length,
      historyTotal,
    },
    currentTasks: [...selected, ...inProgress].sort((a, b) => a.taskId.localeCompare(b.taskId)),
    completedTasks: completed.sort((a, b) => a.taskId.localeCompare(b.taskId)),
  };
}

export async function getAllEmployeeSummaries(): Promise<EmployeeSummaryDTO[]> {
  return withReadOnly((db) =>
    db.users
      .filter((u) => u.role === 'EMPLOYEE')
      .map((u) => mapEmployeeSummary(db, u.userId))
      .filter((e): e is EmployeeSummaryDTO => e !== null)
      .sort((a, b) => a.userId.localeCompare(b.userId))
  );
}

export async function getEmployeeSummaryById(userId: string): Promise<EmployeeSummaryDTO> {
  return withReadOnly((db) => {
    const summary = mapEmployeeSummary(db, userId);
    if (!summary) {
      throw new NotFoundError('Employee account was not found.');
    }
    return summary;
  });
}
