'use client';

import React from 'react';
import { STATUS_META, type ServiceStatus } from '@/lib/types';

interface StatusPillSelectProps {
  value: ServiceStatus;
  editable: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (nextStatus: ServiceStatus) => void;
}

/**
 * Renders a status pill that always sizes to its active label text while
 * still opening a native select menu when editable.
 */
export default function StatusPillSelect({
  value,
  editable,
  disabled,
  ariaLabel,
  onChange,
}: StatusPillSelectProps) {
  const statusMeta = STATUS_META[value];

  if (!editable) {
    return <span className={`status-pill ${statusMeta.className}`}>{statusMeta.label}</span>;
  }

  return (
    <span className={`status-pill status-pill-select ${statusMeta.className}`}>
      <span>{statusMeta.label}</span>
      <svg
        width="11"
        height="11"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
      <select
        aria-label={ariaLabel}
        className="status-select-overlay"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as ServiceStatus)}
      >
        <option value="pending">Pending</option>
        <option value="in_progress">In Progress</option>
        <option value="done">Done</option>
      </select>
    </span>
  );
}
