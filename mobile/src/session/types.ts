/** The three roles, matching the backend `users.role` values. */
export const ROLES = ['muallim', 'parent', 'student'] as const;
export type Role = (typeof ROLES)[number];

/**
 * What the app knows about the signed-in user (supplied by AuthProvider).
 * `mustChangePassword` (absent means false) keeps the user on the change-password screen
 * until a temporary password is replaced (MU-007).
 */
export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; role: Role; mustChangePassword?: boolean };

export const SIGNED_OUT: Session = { status: 'signedOut' };

/** URL of each role's home. Each role has its own URL prefix so routes never collide. */
export const ROLE_HOME = {
  muallim: '/muallim',
  parent: '/parent',
  student: '/student',
} as const satisfies Record<Role, string>;
