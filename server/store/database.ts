import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from '../security/crypto.ts';
import type { PublicUser, TaskEntity, UserEntity, WorkspaceDatabase } from '../types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'workspace-db.json');

function addDaysIso(daysFromNow: number): string {
  const d = new Date();
  d.setUTCHours(17, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function getDemoAdminPassword(): string {
  return process.env.WORKSPACE_ADMIN_INITIAL_PASSWORD?.trim() || 'Admin@123';
}

function getDemoEmployeePassword(): string {
  return process.env.WORKSPACE_EMPLOYEE_INITIAL_PASSWORD?.trim() || 'Emp@123';
}

export function buildSeedDatabase(): WorkspaceDatabase {
  const now = new Date().toISOString();
  const adminPasswordHash = hashPassword(getDemoAdminPassword());
  const employeePasswordHash = hashPassword(getDemoEmployeePassword());

  const users: UserEntity[] = [
    {
      userId: 'USR001',
      username: 'admin',
      email: 'admin@smartworkspace.com',
      fullName: 'Siddharth Menon',
      department: 'Executive Operations',
      jobTitle: 'Workspace Administrator',
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      createdAt: now,
    },
    {
      userId: 'USR002',
      username: 'ananya',
      email: 'ananya@smartworkspace.com',
      fullName: 'Ananya Rao',
      department: 'Platform Engineering',
      jobTitle: 'Senior Backend Engineer',
      passwordHash: employeePasswordHash,
      role: 'EMPLOYEE',
      createdAt: now,
    },
    {
      userId: 'USR003',
      username: 'rohan',
      email: 'rohan@smartworkspace.com',
      fullName: 'Rohan Kulkarni',
      department: 'Product Engineering',
      jobTitle: 'Frontend Developer',
      passwordHash: employeePasswordHash,
      role: 'EMPLOYEE',
      createdAt: now,
    },
    {
      userId: 'USR004',
      username: 'meera',
      email: 'meera@smartworkspace.com',
      fullName: 'Meera Nair',
      department: 'Quality Assurance',
      jobTitle: 'QA Automation Lead',
      passwordHash: employeePasswordHash,
      role: 'EMPLOYEE',
      createdAt: now,
    },
    {
      userId: 'USR005',
      username: 'vikram',
      email: 'vikram@smartworkspace.com',
      fullName: 'Vikram Desai',
      department: 'Cloud Infrastructure',
      jobTitle: 'DevOps Engineer',
      passwordHash: employeePasswordHash,
      role: 'EMPLOYEE',
      createdAt: now,
    },
    {
      userId: 'USR006',
      username: 'priya',
      email: 'priya@smartworkspace.com',
      fullName: 'Priya Sharma',
      department: 'Business Analytics',
      jobTitle: 'Data Systems Analyst',
      passwordHash: employeePasswordHash,
      role: 'EMPLOYEE',
      createdAt: now,
    },
  ];

  const tasks: TaskEntity[] = [
    {
      taskId: 'TASK001',
      title: 'Audit API Rate Limiting Rules',
      description: 'Review gateway throttling policies across all client-facing REST endpoints and document burst limits for Q1 traffic.',
      priority: 'CRITICAL',
      deadline: addDaysIso(2),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'Security',
      version: 1,
    },
    {
      taskId: 'TASK002',
      title: 'Optimize Quarterly Payroll Export',
      description: 'Benchmark the CSV export batch job against 50,000 rows and eliminate redundant database joins during generation.',
      priority: 'HIGH',
      deadline: addDaysIso(4),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'Backend',
      version: 1,
    },
    {
      taskId: 'TASK003',
      title: 'Standardize Invoice Email Templates',
      description: 'Consolidate billing confirmation and overdue reminder layouts with accessible typography and consistent footer links.',
      priority: 'MEDIUM',
      deadline: addDaysIso(6),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'Design',
      version: 1,
    },
    {
      taskId: 'TASK004',
      title: 'Automate Regression Smoke Suite',
      description: 'Add end-to-end assertions covering login validation, role guards, and task status transitions before release freeze.',
      priority: 'HIGH',
      deadline: addDaysIso(3),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'QA',
      version: 1,
    },
    {
      taskId: 'TASK005',
      title: 'Rotate Staging TLS Certificates',
      description: 'Renew wildcard certificates on staging load balancers and verify zero-downtime handshake across internal services.',
      priority: 'CRITICAL',
      deadline: addDaysIso(1),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'DevOps',
      version: 1,
    },
    {
      taskId: 'TASK006',
      title: 'Reconcile Vendor Onboarding Metrics',
      description: 'Validate completion funnels across Q4 partner cohorts and flag approval bottlenecks exceeding 48 hours.',
      priority: 'MEDIUM',
      deadline: addDaysIso(8),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'Analytics',
      version: 1,
    },
    {
      taskId: 'TASK007',
      title: 'Implement Keyboard Focus Audit',
      description: 'Check modal focus trapping, table row navigation, and skip links across all workspace views for accessibility compliance.',
      priority: 'MEDIUM',
      deadline: addDaysIso(7),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'Frontend',
      version: 1,
    },
    {
      taskId: 'TASK008',
      title: 'Archive Deprecated Webhook Logs',
      description: 'Move delivery logs older than 180 days into cold retention storage while keeping summary counters queryable.',
      priority: 'LOW',
      deadline: addDaysIso(12),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'DevOps',
      version: 1,
    },
    {
      taskId: 'TASK009',
      title: 'Draft Role Access Review Checklist',
      description: 'Prepare quarterly permission audit workbook mapping workspace roles to administrative actions for compliance sign-off.',
      priority: 'LOW',
      deadline: addDaysIso(10),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'Operations',
      version: 1,
    },
    {
      taskId: 'TASK010',
      title: 'Benchmark Mobile Dashboard Load Time',
      description: 'Profile bundle payload and initial data fetch latency on mid-tier devices and recommend top three optimizations.',
      priority: 'HIGH',
      deadline: addDaysIso(5),
      status: 'AVAILABLE',
      createdAt: now,
      updatedAt: now,
      createdBy: 'USR001',
      category: 'Frontend',
      version: 1,
    },
  ];

  return {
    nextTaskNumber: 11,
    nextAssignmentNumber: 1,
    users,
    tasks,
    assignments: [],
    passwordResets: [],
  };
}

let cachedDb: WorkspaceDatabase | null = null;
let lockChain: Promise<void> = Promise.resolve();

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeDatabaseAtomic(db: WorkspaceDatabase): void {
  ensureDir();
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

export function loadDatabaseSync(): WorkspaceDatabase {
  if (cachedDb) {
    return cachedDb;
  }
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as WorkspaceDatabase;
      if (Array.isArray(parsed.users) && Array.isArray(parsed.tasks) && Array.isArray(parsed.assignments)) {
        if (!Array.isArray(parsed.passwordResets)) {
          parsed.passwordResets = [];
        }
        cachedDb = parsed;
        return cachedDb;
      }
    } catch (err) {
      console.error('[DB] Failed to parse workspace-db.json, re-seeding:', err);
    }
  }
  const seeded = buildSeedDatabase();
  writeDatabaseAtomic(seeded);
  cachedDb = seeded;
  console.log(`[DB] Seeded Smart Workspace with ${seeded.users.length} users and ${seeded.tasks.length} tasks.`);
  return cachedDb;
}

/**
 * Serialized async transaction mutex.
 * Guarantees that concurrent task claims execute atomically so two employees
 * can never claim the same task simultaneously (analogous to SELECT ... FOR UPDATE).
 */
export async function withTransaction<T>(fn: (db: WorkspaceDatabase) => T | Promise<T>): Promise<T> {
  let release!: () => void;
  const previous = lockChain;
  lockChain = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;
  try {
    const db = loadDatabaseSync();
    const snapshot = structuredClone(db);
    try {
      const result = await fn(snapshot);
      writeDatabaseAtomic(snapshot);
      cachedDb = snapshot;
      return result;
    } catch (error) {
      // Automatic rollback: discard snapshot mutations on error
      throw error;
    }
  } finally {
    release();
  }
}

export async function withReadOnly<T>(fn: (db: WorkspaceDatabase) => T | Promise<T>): Promise<T> {
  await lockChain;
  const db = loadDatabaseSync();
  return fn(db);
}

export function toPublicUser(user: UserEntity): PublicUser {
  return {
    userId: user.userId,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    department: user.department,
    jobTitle: user.jobTitle,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export async function resetDatabaseToSeed(): Promise<void> {
  await withTransaction(async (db) => {
    const fresh = buildSeedDatabase();
    db.nextTaskNumber = fresh.nextTaskNumber;
    db.nextAssignmentNumber = fresh.nextAssignmentNumber;
    db.users = fresh.users;
    db.tasks = fresh.tasks;
    db.assignments = fresh.assignments;
    db.passwordResets = [];
  });
}
