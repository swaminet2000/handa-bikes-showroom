import type { LogStatus, LogType, ServiceStatus, UserRole } from './types';

export const REG_NUMBER_PATTERN = /^[A-Z0-9 -]+$/;
export const VALID_ROLES: UserRole[] = ['pending', 'mechanic', 'editor', 'manager'];
export const VALID_STATUSES: ServiceStatus[] = ['pending', 'in_progress', 'done'];
export const VALID_LOG_TYPES: LogType[] = [
  'purchase',
  'service',
  'repair',
  'reminder',
  'status_change',
  'inspection',
];
export const VALID_LOG_STATUSES: LogStatus[] = ['pending', 'in_progress', 'done', 'logged'];

export function sanitizeStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function sanitizeNumber(value: unknown, fallback = 0, min = 0, max = 10_000_000): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function sanitizeServices(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, 100) : ''))
    .filter(Boolean)
    .slice(0, 20);
}

export interface BikePayloadInput {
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
  estimatedCost: number;
}

export function validateBikeInput(
  raw: Record<string, unknown>
): { ok: true; data: BikePayloadInput } | { ok: false; error: string } {
  const registrationNumber = sanitizeStr(raw.registrationNumber, 30).toUpperCase();
  if (!registrationNumber || !REG_NUMBER_PATTERN.test(registrationNumber)) {
    return {
      ok: false,
      error: 'Registration number is required and may only contain uppercase letters, numbers, spaces, and hyphens.',
    };
  }

  const model = sanitizeStr(raw.model, 100);
  if (!model) return { ok: false, error: 'Bike model is required.' };

  const ownerName = sanitizeStr(raw.ownerName, 120);
  if (!ownerName) return { ok: false, error: 'Owner name is required.' };

  const ownerPhone = sanitizeStr(raw.ownerPhone, 25);
  if (!ownerPhone) return { ok: false, error: 'Owner phone number is required.' };

  const purchaseDate = sanitizeStr(raw.purchaseDate, 20);
  if (!purchaseDate) return { ok: false, error: 'Purchase date is required.' };

  const nextServiceDueDate = sanitizeStr(raw.nextServiceDueDate, 20);
  if (!nextServiceDueDate) return { ok: false, error: 'Next service due date is required.' };

  const servicesNeeded = sanitizeServices(raw.servicesNeeded);
  if (servicesNeeded.length === 0) {
    return { ok: false, error: 'Select or enter at least one service needed.' };
  }

  const rawStatus = sanitizeStr(raw.serviceStatus, 20) as ServiceStatus;
  const serviceStatus: ServiceStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'pending';

  const rawFuel = sanitizeStr(raw.fuelType, 20);
  const fuelType: 'Petrol' | 'Electric' = rawFuel === 'Electric' ? 'Electric' : 'Petrol';

  return {
    ok: true,
    data: {
      registrationNumber,
      model,
      brand: sanitizeStr(raw.brand, 60) || 'Handa',
      variant: sanitizeStr(raw.variant, 80) || 'Standard',
      year: sanitizeNumber(raw.year, new Date().getFullYear(), 1995, new Date().getFullYear() + 1),
      color: sanitizeStr(raw.color, 50) || 'Racing Red',
      engineNumber: sanitizeStr(raw.engineNumber, 50),
      chassisNumber: sanitizeStr(raw.chassisNumber, 50),
      odometerKm: sanitizeNumber(raw.odometerKm, 0, 0, 500_000),
      fuelType,
      ownerName,
      ownerPhone,
      ownerEmail: sanitizeStr(raw.ownerEmail, 254),
      ownerAddress: sanitizeStr(raw.ownerAddress, 300),
      purchaseDate,
      warrantyUntil: sanitizeStr(raw.warrantyUntil, 20),
      insuranceUntil: sanitizeStr(raw.insuranceUntil, 20),
      lastServiceDate: sanitizeStr(raw.lastServiceDate, 20),
      nextServiceDueDate,
      nextServiceDueKm: sanitizeNumber(raw.nextServiceDueKm, 0, 0, 600_000),
      servicesNeeded,
      serviceStatus,
      assignedMechanicName: sanitizeStr(raw.assignedMechanicName, 120),
      estimatedCost: sanitizeNumber(raw.estimatedCost, 0, 0, 500_000),
    },
  };
}
