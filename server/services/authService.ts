import crypto from 'node:crypto';
import {
  generateResetCode,
  hashPassword,
  hashResetCode,
  issueSessionToken,
  verifyPassword,
} from '../security/crypto.ts';
import { UnauthorizedError, ValidationError } from '../security/errors.ts';
import { toPublicUser, withReadOnly, withTransaction } from '../store/database.ts';
import type { PublicUser } from '../types.ts';

export async function login(identifier: unknown, password: unknown): Promise<{
  token: string;
  user: PublicUser;
}> {
  if (typeof identifier !== 'string' || !identifier.trim()) {
    throw new ValidationError('Email or username is required.');
  }
  if (typeof password !== 'string' || !password) {
    throw new ValidationError('Password is required.');
  }
  const normalized = identifier.trim().toLowerCase();

  return withReadOnly((db) => {
    const user = db.users.find(
      (u) => u.email.toLowerCase() === normalized || u.username.toLowerCase() === normalized
    );
    if (!user || !verifyPassword(password, user.passwordHash)) {
      console.warn(`[AUTH] Failed login attempt for identifier="${normalized}"`);
      throw new UnauthorizedError('Invalid email/username or password. Please verify your credentials.');
    }
    const publicUser = toPublicUser(user);
    const token = issueSessionToken(publicUser);
    console.log(`[AUTH] Login success user=${publicUser.username} role=${publicUser.role}`);
    return { token, user: publicUser };
  });
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  return withReadOnly((db) => {
    const user = db.users.find((u) => u.userId === userId);
    if (!user) {
      throw new UnauthorizedError('Session user not found.');
    }
    return toPublicUser(user);
  });
}

export async function requestPasswordReset(identifier: unknown): Promise<{
  message: string;
  expiresInMinutes: number;
  demoVerificationCode?: string;
}> {
  if (typeof identifier !== 'string' || !identifier.trim()) {
    throw new ValidationError('Please enter your registered email or username.');
  }
  const normalized = identifier.trim().toLowerCase();

  return withTransaction((db) => {
    const user = db.users.find(
      (u) => u.email.toLowerCase() === normalized || u.username.toLowerCase() === normalized
    );
    if (!user) {
      // Do not leak account existence
      return {
        message: 'If an account matches that email or username, a 6-digit verification code has been issued.',
        expiresInMinutes: 15,
      };
    }
    const code = generateResetCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    // Invalidate older unused codes for this user
    for (const existing of db.passwordResets) {
      if (existing.userId === user.userId && !existing.used) {
        existing.used = true;
      }
    }
    db.passwordResets.push({
      tokenId: `RST-${crypto.randomBytes(6).toString('hex')}`,
      userId: user.userId,
      codeHash: hashResetCode(code),
      expiresAt,
      used: false,
    });
    console.log(`[AUTH] Password reset code issued for user=${user.username}`);
    return {
      message: 'A 6-digit verification code has been generated. Because email delivery is not configured in this local workspace, your demo code is displayed below.',
      expiresInMinutes: 15,
      demoVerificationCode: code,
    };
  });
}

export async function confirmPasswordReset(
  identifier: unknown,
  code: unknown,
  newPassword: unknown
): Promise<{ message: string }> {
  if (typeof identifier !== 'string' || !identifier.trim()) {
    throw new ValidationError('Email or username is required.');
  }
  if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
    throw new ValidationError('Enter the 6-digit verification code.');
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new ValidationError('New password must be at least 6 characters long.');
  }
  if (newPassword.length > 128) {
    throw new ValidationError('Password cannot exceed 128 characters.');
  }

  const normalized = identifier.trim().toLowerCase();
  const codeHash = hashResetCode(code.trim());
  const nowIso = new Date().toISOString();

  return withTransaction((db) => {
    const user = db.users.find(
      (u) => u.email.toLowerCase() === normalized || u.username.toLowerCase() === normalized
    );
    if (!user) {
      throw new ValidationError('Invalid or expired verification code.');
    }
    const token = db.passwordResets.find(
      (r) => r.userId === user.userId && !r.used && r.codeHash === codeHash && r.expiresAt > nowIso
    );
    if (!token) {
      throw new ValidationError('Invalid or expired verification code. Request a new code and try again.');
    }
    token.used = true;
    user.passwordHash = hashPassword(newPassword);
    console.log(`[AUTH] Password reset completed for user=${user.username}`);
    return { message: 'Your password has been updated. You can now sign in with your new password.' };
  });
}

export async function getDirectoryOverview(): Promise<Array<{
  username: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'EMPLOYEE';
  jobTitle: string;
}>> {
  return withReadOnly((db) =>
    db.users.map((u) => ({
      username: u.username,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      jobTitle: u.jobTitle,
    }))
  );
}
