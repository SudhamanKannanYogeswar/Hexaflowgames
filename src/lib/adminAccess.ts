/**
 * Verified Tester / Admin Access Gate
 *
 * Security rule: NEVER grant tester or admin privileges from an editable
 * guest display name or localStorage flag. Privileges activate strictly when
 * Firebase Authentication has verified the Google account email address.
 */
export const TESTER_ADMIN_EMAIL = 'sudruk02@gmail.com';

export interface AuthUserLike {
  email?: string | null;
  emailVerified?: boolean;
}

export function isTesterAdmin(user: AuthUserLike | null | undefined): boolean {
  if (!user || user.emailVerified !== true || typeof user.email !== 'string') {
    return false;
  }
  return user.email.trim().toLowerCase() === TESTER_ADMIN_EMAIL;
}
