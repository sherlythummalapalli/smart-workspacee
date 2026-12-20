import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import type { TaskDTO, TaskPriority } from '../types';
import { Modal } from './Modal';

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTask: TaskDTO | null;
  onSave: (payload: {
    title: string;
    description: string;
    priority: TaskPriority;
    deadline: string;
    category: string;
  }) => Promise<void>;
}

const CATEGORIES = [
  'Backend',
  'Frontend',
  'Security',
  'Design',
  'QA',
  'DevOps',
  'Analytics',
  'Operations',
];

const PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function defaultDeadline(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 5);
  return d.toISOString().slice(0, 10);
}

export function TaskFormModal({ open, onClose, editingTask, onSave }: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [category, setCategory] = useState('Operations');
  const [deadline, setDeadline] = useState(defaultDeadline());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setPriority(editingTask.priority);
      setCategory(editingTask.category || 'Operations');
      setDeadline(editingTask.deadline);
    } else {
      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
      setCategory('Operations');
      setDeadline(defaultDeadline());
    }
    setError(null);
  }, [open, editingTask]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError('Task title must be at least 3 characters long.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Task description must be at least 10 characters long.');
      return;
    }
    if (!deadline) {
      setError('Select a task deadline.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        deadline,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTask ? `Edit ${editingTask.taskId}` : 'Publish new task'}
      subtitle={
        editingTask
          ? 'Changes apply immediately across employee dashboards.'
          : 'A unique Task ID is generated automatically and published as Available.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="task-title" className="block text-sm font-medium text-slate-800 mb-1.5">
            Task title
          </label>
          <input
            id="task-title"
            type="text"
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Review Backup Retention Schedule"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="task-desc" className="block text-sm font-medium text-slate-800 mb-1.5">
            Description
          </label>
          <textarea
            id="task-desc"
            rows={3}
            maxLength={800}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe scope, expected deliverable, and verification criteria."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="task-priority" className="block text-sm font-medium text-slate-800 mb-1.5">
              Priority
            </label>
            <select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p.charAt(0) + p.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-category" className="block text-sm font-medium text-slate-800 mb-1.5">
              Team area
            </label>
            <select
              id="task-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-deadline" className="block text-sm font-medium text-slate-800 mb-1.5">
              Deadline
            </label>
            <input
              id="task-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3 py-2.5 text-sm font-mono-data border border-slate-300 rounded-lg bg-white text-slate-900"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg whitespace-nowrap"
          >
            {saving ? 'Saving...' : editingTask ? 'Save changes' : 'Publish task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
