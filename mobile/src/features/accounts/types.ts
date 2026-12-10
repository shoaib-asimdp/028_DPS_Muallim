import type { LoginSummary, StudentStatus } from '@/features/students/types';

export type Relationship = 'mother' | 'father' | 'guardian' | 'other';
export const RELATIONSHIPS: Relationship[] = ['mother', 'father', 'guardian', 'other'];

/** `active` / `inactive` (switched off) / `all`. */
export type ParentFilter = 'active' | 'inactive' | 'all';

export type LinkedChild = {
  id: string;
  full_name: string;
  status: StudentStatus;
  relationship: Relationship;
};

export type Parent = {
  id: string;
  full_name: string;
  login_id: string;
  phone: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  children: LinkedChild[];
};

export type ParentPage = { items: Parent[]; total: number; limit: number; offset: number };

export type ParentInput = { full_name: string; login_id: string; phone: string | null };
export type ParentChanges = { full_name?: string; phone?: string | null };

/** Create and reset responses: the only time a temporary password is shown. */
export type ParentCreated = { parent: Parent; temporary_password: string };
export type StudentLoginCreated = { login: LoginSummary; temporary_password: string };
export type TemporaryPassword = { temporary_password: string };

export type LinkedParent = {
  id: string;
  full_name: string;
  login_id: string;
  phone: string | null;
  is_active: boolean;
  relationship: Relationship;
};

export type AccountState = { id: string; is_active: boolean; must_change_password: boolean };
