export type StudentStatus = 'active' | 'paused' | 'left';
/** `current` = active + paused (the Muallim's default list). */
export type StudentFilter = 'current' | 'paused' | 'left' | 'all';

/** What the Muallim sees. Parents and students get the same minus the private fields. */
export type Student = {
  id: string;
  full_name: string;
  enrolled_on: string; // YYYY-MM-DD
  status: StudentStatus;
  left_on: string | null;
  muallim_notes?: string | null;
  has_login?: boolean;
};

export type StudentPage = { items: Student[]; total: number; limit: number; offset: number };

export type StudentInput = {
  full_name: string;
  enrolled_on: string;
  muallim_notes: string | null;
};

export type StudentChanges = Partial<
  StudentInput & { status: StudentStatus; left_on: string | null }
>;
