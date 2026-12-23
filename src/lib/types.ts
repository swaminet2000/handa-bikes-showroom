export type UserRole = 'pending' | 'mechanic' | 'editor' | 'manager';
export type ActiveRole = 'mechanic' | 'editor' | 'manager';

export type ServiceStatus = 'pending' | 'in_progress' | 'done';

export type LogType =
  | 'purchase'
  | 'service'
  | 'repair'
  | 'reminder'
  | 'status_change'
  | 'inspection';

export type LogStatus = 'pending' | 'in_progress' | 'done' | 'logged';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface StaffInvite {
  email: string;
  role: ActiveRole;
  invitedByUid: string;
  createdAt: string;
}

export interface BikeRecord {
  id: string;
  registrationNumber: string;
  model: string;
  brand: string;
  variant: string;
  year: number;
  color: string;
  engineNumber: string;
  chassisNumber: string;
  odometerKm: number;
  fuelType: 'Petrol' | 'Electric';
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  ownerAddress: string;
  purchaseDate: string;
  warrantyUntil: string;
  insuranceUntil: string;
  lastServiceDate: string;
  nextServiceDueDate: string;
  nextServiceDueKm: number;
  servicesNeeded: string[];
  serviceStatus: ServiceStatus;
  assignedMechanicName: string;
  assignedMechanicUid: string;
  estimatedCost: number;
  reminderSent: boolean;
  lastReminderAt: string;
  reminderNote: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceLog {
  id: string;
  bikeId: string;
  date: string;
  type: LogType;
  title: string;
  description: string;
  servicesPerformed: string[];
  odometerKm: number;
  cost: number;
  status: LogStatus;
  performedBy: string;
  performedByUid: string;
  createdAt: string;
}

export type ReminderState = 'overdue' | 'due_soon' | 'sent' | 'upcoming' | 'done';

export const ROLE_META: Record<
  UserRole,
  { label: string; badgeClass: string; summary: string; permissions: string[] }
> = {
  pending: {
    label: 'Pending Approval',
    badgeClass: 'status-pending',
    summary: 'Waiting for the Showroom Manager to assign a Mechanic, Editor, or Manager role.',
    permissions: ['No access to bikes or customer data until approved'],
  },
  mechanic: {
    label: 'Mechanic',
    badgeClass: 'role-mechanic',
    summary: 'Updates service progress, odometer readings, and repair logs on the workshop floor.',
    permissions: [
      'View bike list & details',
      'Update status (Pending / In Progress / Done)',
      'Add service & repair history logs',
    ],
  },
  editor: {
    label: 'Editor',
    badgeClass: 'role-editor',
    summary: 'Manages bike bookings, owner records, service schedules, and customer reminders.',
    permissions: [
      'Add new bikes',
      'View & edit bike / owner details',
      'Update services needed & due dates',
      'Send & log service reminders',
    ],
  },
  manager: {
    label: 'Manager',
    badgeClass: 'role-manager',
    summary: 'Showroom oversight including deleting bikes and assigning staff roles.',
    permissions: [
      'Delete bikes',
      'Manage staff roles & permissions',
      'Full edit, status & reminder access',
    ],
  },
};

export const STATUS_META: Record<ServiceStatus, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'status-pending' },
  in_progress: { label: 'In Progress', className: 'status-progress' },
  done: { label: 'Done', className: 'status-done' },
};

export const COMMON_SERVICES: string[] = [
  'Full Engine Oil Change',
  'Brake Pad Inspection & Cleaning',
  'Chain Cleaning & Lubrication',
  'Air Filter Replacement',
  'Spark Plug Check',
  'Battery Health Test',
  'Tyre Pressure & Tread Check',
  'Clutch & Throttle Adjustment',
  'Coolant Top-Up',
  'Electrical & Lights Check',
  'Wash & Polish',
  'ECU Diagnostics Scan',
];

export function canAddBike(role: UserRole): boolean {
  return role === 'editor';
}

export function canDeleteBike(role: UserRole): boolean {
  return role === 'manager';
}

export function canEditBikeDetails(role: UserRole): boolean {
  return role === 'editor' || role === 'manager';
}

export function canUpdateServiceStatus(role: UserRole): boolean {
  return role === 'mechanic' || role === 'manager';
}

export function canSendReminder(role: UserRole): boolean {
  return role === 'editor' || role === 'manager';
}

export function canManageRoles(role: UserRole): boolean {
  return role === 'manager';
}

export function getDaysUntil(dateStr: string): number {
  if (!dateStr) return 999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 999;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getReminderState(bike: BikeRecord): {
  state: ReminderState;
  label: string;
  needsReminder: boolean;
  daysUntilDue: number;
} {
  const days = getDaysUntil(bike.nextServiceDueDate);
  if (bike.serviceStatus === 'done' && days > 10) {
    return { state: 'done', label: 'Up to date', needsReminder: false, daysUntilDue: days };
  }
  if (bike.reminderSent && bike.serviceStatus !== 'done' && days <= 10) {
    return { state: 'sent', label: 'Reminded', needsReminder: false, daysUntilDue: days };
  }
  if (days < 0 && bike.serviceStatus !== 'done') {
    const abs = Math.abs(days);
    return {
      state: 'overdue',
      label: `Overdue ${abs}d`,
      needsReminder: true,
      daysUntilDue: days,
    };
  }
  if (days <= 7 && bike.serviceStatus !== 'done') {
    return {
      state: 'due_soon',
      label: days === 0 ? 'Due today' : `Due in ${days}d`,
      needsReminder: true,
      daysUntilDue: days,
    };
  }
  return {
    state: 'upcoming',
    label: days === 999 ? 'Scheduled' : `In ${days}d`,
    needsReminder: false,
    daysUntilDue: days,
  };
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const raw = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatINR(amount: number | null | undefined): string {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatKm(km: number | null | undefined): string {
  const num = Number(km || 0);
  return `${num.toLocaleString('en-IN')} km`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
