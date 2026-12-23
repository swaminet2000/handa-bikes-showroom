'use client';

import React from 'react';
import {
  canDeleteBike,
  canSendReminder,
  canUpdateServiceStatus,
  formatDate,
  formatINR,
  getReminderState,
  STATUS_META,
  type BikeRecord,
  type ServiceStatus,
  type UserRole,
} from '@/lib/types';
import { IconBell, IconBike, IconChevronRight, IconClock, IconTrash, IconCheck } from './Icons';

interface BikeTableProps {
  bikes: BikeRecord[];
  selectedBikeId: string | null;
  effectiveRole: UserRole;
  busyBikeId: string | null;
  onSelectBike: (bike: BikeRecord) => void;
  onStatusChange: (bike: BikeRecord, nextStatus: ServiceStatus) => void;
  onQuickRemind: (bike: BikeRecord) => void;
  onRequestDelete: (bike: BikeRecord) => void;
}

export default function BikeTable({
  bikes,
  selectedBikeId,
  effectiveRole,
  busyBikeId,
  onSelectBike,
  onStatusChange,
  onQuickRemind,
  onRequestDelete,
}: BikeTableProps) {
  const allowStatus = canUpdateServiceStatus(effectiveRole);
  const allowRemind = canSendReminder(effectiveRole);
  const allowDelete = canDeleteBike(effectiveRole);

  if (bikes.length === 0) {
    return (
      <div className="empty-state">
        <IconBike size={38} />
        <h3>No bikes match your filter</h3>
        <p>Try clearing your search or switching status tabs to see other showroom service bookings.</p>
      </div>
    );
  }

  return (
    <div className="table-scroll">
      <table className="bike-table" id="bikes-table">
        <thead>
          <tr>
            <th>Bike Number</th>
            <th>Model &amp; Details</th>
            <th>Owner</th>
            <th>Services Needed</th>
            <th>Status</th>
            <th>Service Reminder</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {bikes.map((bike) => {
            const reminder = getReminderState(bike);
            const statusMeta = STATUS_META[bike.serviceStatus];
            const isBusy = busyBikeId === bike.id;
            const visibleServices = bike.servicesNeeded.slice(0, 2);
            const extraCount = bike.servicesNeeded.length - visibleServices.length;

            return (
              <tr
                key={bike.id}
                id={`bike-row-${bike.id}`}
                className={selectedBikeId === bike.id ? 'row-selected' : ''}
                onClick={() => onSelectBike(bike)}
              >
                <td>
                  <div className="plate-badge">
                    <span className="plate-ind">IND</span>
                    <span className="plate-num">{bike.registrationNumber}</span>
                  </div>
                </td>

                <td>
                  <div className="bike-model-name">{bike.model}</div>
                  <div className="bike-model-meta">
                    {bike.year} · {bike.color} · {formatINR(bike.estimatedCost)}
                  </div>
                </td>

                <td>
                  <div className="owner-name">{bike.ownerName}</div>
                  <div className="owner-phone">{bike.ownerPhone}</div>
                </td>

                <td>
                  <div className="services-list">
                    {visibleServices.map((srv) => (
                      <span key={srv} className="service-chip">
                        {srv}
                      </span>
                    ))}
                    {extraCount > 0 && (
                      <span className="service-chip service-chip-more">+{extraCount} more</span>
                    )}
                  </div>
                </td>

                <td onClick={(e) => e.stopPropagation()}>
                  {allowStatus ? (
                    <select
                      aria-label={`Service status for ${bike.registrationNumber}`}
                      className={`status-select ${statusMeta.className}`}
                      value={bike.serviceStatus}
                      disabled={isBusy}
                      onChange={(e) => onStatusChange(bike, e.target.value as ServiceStatus)}
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Done</option>
                    </select>
                  ) : (
                    <span className={`status-pill ${statusMeta.className}`}>{statusMeta.label}</span>
                  )}
                </td>

                <td onClick={(e) => e.stopPropagation()}>
                  <div className="reminder-cell">
                    <span className={`reminder-pill reminder-${reminder.state}`}>
                      {reminder.state === 'sent' ? (
                        <IconCheck size={12} />
                      ) : reminder.needsReminder ? (
                        <IconBell size={12} />
                      ) : (
                        <IconClock size={12} />
                      )}
                      <span>{reminder.label}</span>
                    </span>
                    <div className="reminder-date">
                      Due: {formatDate(bike.nextServiceDueDate)}
                    </div>
                    {reminder.needsReminder && allowRemind && (
                      <button
                        type="button"
                        className="btn btn-remind"
                        disabled={isBusy}
                        onClick={() => onQuickRemind(bike)}
                      >
                        <IconBell size={12} />
                        <span>Send Reminder</span>
                      </button>
                    )}
                  </div>
                </td>

                <td onClick={(e) => e.stopPropagation()}>
                  <div className="actions-cell">
                    {allowDelete && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost"
                        title={`Delete ${bike.registrationNumber}`}
                        aria-label={`Delete ${bike.registrationNumber}`}
                        disabled={isBusy}
                        onClick={() => onRequestDelete(bike)}
                      >
                        <IconTrash size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      title="Open bike details"
                      aria-label={`View details for ${bike.registrationNumber}`}
                      onClick={() => onSelectBike(bike)}
                    >
                      <IconChevronRight size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
