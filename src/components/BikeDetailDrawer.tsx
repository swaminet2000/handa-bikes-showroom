'use client';

import React, { useEffect, useState } from 'react';
import {
  canDeleteBike,
  canEditBikeDetails,
  canSendReminder,
  canUpdateServiceStatus,
  COMMON_SERVICES,
  formatDate,
  formatDateTime,
  formatINR,
  formatKm,
  getReminderState,
  STATUS_META,
  todayISO,
  type BikeRecord,
  type LogType,
  type ServiceLog,
  type ServiceStatus,
  type UserRole,
} from '@/lib/types';
import { getAuthHeader } from '@/lib/firebase-client';
import {
  IconBell,
  IconCalendar,
  IconCheck,
  IconEdit,
  IconMail,
  IconPhone,
  IconPlus,
  IconTrash,
  IconX,
} from './Icons';

interface BikeDetailDrawerProps {
  bike: BikeRecord;
  effectiveRole: UserRole;
  onClose: () => void;
  onBikeUpdated: (bike: BikeRecord) => void;
  onRequestDelete: (bike: BikeRecord) => void;
  onStatusChange: (bike: BikeRecord, nextStatus: ServiceStatus, note?: string) => Promise<void>;
  onSendReminder: (bike: BikeRecord, note: string) => Promise<ServiceLog | null>;
  onToast: (message: string, variant?: 'default' | 'success' | 'error') => void;
}

type DrawerTab = 'overview' | 'owner' | 'history';

export default function BikeDetailDrawer({
  bike,
  effectiveRole,
  onClose,
  onBikeUpdated,
  onRequestDelete,
  onStatusChange,
  onSendReminder,
  onToast,
}: BikeDetailDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('overview');
  const [logs, setLogs] = useState<ServiceLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [reminderNote, setReminderNote] = useState('');
  const [sendingReminder, setSendingReminder] = useState(false);

  // Edit mode state
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [formState, setFormState] = useState<BikeRecord>(bike);
  const [customService, setCustomService] = useState('');

  // History add form state
  const [showAddLog, setShowAddLog] = useState(false);
  const [logTitle, setLogTitle] = useState('');
  const [logDesc, setLogDesc] = useState('');
  const [logType, setLogType] = useState<LogType>('service');
  const [logDate, setLogDate] = useState(todayISO());
  const [logCost, setLogCost] = useState('');
  const [logOdo, setLogOdo] = useState(String(bike.odometerKm || 0));
  const [savingLog, setSavingLog] = useState(false);

  const allowEdit = canEditBikeDetails(effectiveRole);
  const allowStatus = canUpdateServiceStatus(effectiveRole);
  const allowRemind = canSendReminder(effectiveRole);
  const allowDelete = canDeleteBike(effectiveRole);

  const reminder = getReminderState(bike);
  const statusMeta = STATUS_META[bike.serviceStatus];

  useEffect(() => {
    setFormState(bike);
    setLogOdo(String(bike.odometerKm || 0));
  }, [bike]);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      setLoadingLogs(true);
      try {
        const headers = await getAuthHeader();
        const res = await fetch(`/api/bikes/${bike.id}`, { headers });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load history');
        if (active) setLogs(Array.isArray(data.logs) ? data.logs : []);
      } catch (err) {
        if (active) {
          onToast(err instanceof Error ? err.message : 'Unable to load history.', 'error');
        }
      } finally {
        if (active) setLoadingLogs(false);
      }
    }
    loadHistory();
    return () => {
      active = false;
    };
  }, [bike.id, bike.updatedAt, onToast]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`/api/bikes/${bike.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(formState),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update bike details.');
      onBikeUpdated(data.bike);
      setEditing(false);
      onToast('Bike and owner details saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleRemindSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSendingReminder(true);
    try {
      const note =
        reminderNote.trim() ||
        `Sent servicing reminder to ${bike.ownerName} for ${bike.registrationNumber}.`;
      const created = await onSendReminder(bike, note);
      if (created) {
        setLogs((prev) => [created, ...prev]);
        setReminderNote('');
      }
    } finally {
      setSendingReminder(false);
    }
  }

  async function handleAddLog(e: React.FormEvent) {
    e.preventDefault();
    if (!logTitle.trim() || !logDesc.trim()) {
      onToast('Please enter both a title and description.', 'error');
      return;
    }
    setSavingLog(true);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`/api/bikes/${bike.id}/history`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: logTitle.trim(),
          description: logDesc.trim(),
          type: logType,
          date: logDate,
          cost: Number(logCost) || 0,
          odometerKm: Number(logOdo) || bike.odometerKm,
          status: 'done',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add history entry.');
      setLogs((prev) => [data.log, ...prev]);
      setLogTitle('');
      setLogDesc('');
      setLogCost('');
      setShowAddLog(false);
      onToast('History entry recorded.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save entry.', 'error');
    } finally {
      setSavingLog(false);
    }
  }

  function toggleServiceItem(service: string) {
    setFormState((prev) => {
      const exists = prev.servicesNeeded.includes(service);
      return {
        ...prev,
        servicesNeeded: exists
          ? prev.servicesNeeded.filter((s) => s !== service)
          : [...prev.servicesNeeded, service],
      };
    });
  }

  function addCustomService() {
    const trimmed = customService.trim();
    if (!trimmed) return;
    setFormState((prev) =>
      prev.servicesNeeded.includes(trimmed)
        ? prev
        : { ...prev, servicesNeeded: [...prev.servicesNeeded, trimmed] }
    );
    setCustomService('');
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${bike.registrationNumber}`}
    >
      <div className="modal" style={{ width: 'min(840px, 100%)' }}>
        <header className="modal-header">
          <div className="drawer-title-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div className="plate-badge">
                <span className="plate-ind">IND</span>
                <span className="plate-num">{bike.registrationNumber}</span>
              </div>
              <span className={`reminder-pill reminder-${reminder.state}`}>
                {reminder.label}
              </span>
            </div>
            <div>
              <h2 className="drawer-bike-title">{bike.model}</h2>
              <div className="drawer-bike-sub">
                {bike.brand} · {bike.variant} · {bike.year} · {bike.color}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            aria-label="Close popup"
            onClick={onClose}
          >
            <IconX size={18} />
          </button>
        </header>

        <div className="drawer-quickbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
              Service Status:
            </span>
            {allowStatus ? (
              <select
                aria-label="Update service status"
                className={`status-select ${statusMeta.className}`}
                value={bike.serviceStatus}
                onChange={(e) => onStatusChange(bike, e.target.value as ServiceStatus)}
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            ) : (
              <span className={`status-pill ${statusMeta.className}`}>{statusMeta.label}</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {allowEdit && tab === 'overview' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditing((v) => !v)}
              >
                <IconEdit size={14} />
                <span>{editing ? 'Cancel Edit' : 'Edit Details'}</span>
              </button>
            )}
            {allowDelete && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => onRequestDelete(bike)}
              >
                <IconTrash size={14} />
                <span>Delete Bike</span>
              </button>
            )}
          </div>
        </div>

        <nav className="drawer-tabs" aria-label="Bike detail sections">
          <button
            type="button"
            className={`drawer-tab ${tab === 'overview' ? 'active' : ''}`}
            onClick={() => setTab('overview')}
          >
            Overview &amp; Specs
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === 'owner' ? 'active' : ''}`}
            onClick={() => {
              setEditing(false);
              setTab('owner');
            }}
          >
            Owner Details
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setEditing(false);
              setTab('history');
            }}
          >
            History ({logs.length})
          </button>
        </nav>

        <div className="drawer-body">
          {tab === 'overview' && !editing && (
            <>
              <div className="detail-section">
                <h3 className="detail-section-title">Important Dates</h3>
                <div className="spec-grid">
                  <div className="spec-item">
                    <div className="spec-label">Purchase Date</div>
                    <div className="spec-value">{formatDate(bike.purchaseDate)}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Next Service Due</div>
                    <div className="spec-value">{formatDate(bike.nextServiceDueDate)}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Last Service Date</div>
                    <div className="spec-value">{formatDate(bike.lastServiceDate)}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Warranty Valid Until</div>
                    <div className="spec-value">{formatDate(bike.warrantyUntil)}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Insurance Valid Until</div>
                    <div className="spec-value">{formatDate(bike.insuranceUntil)}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Next Service Odometer</div>
                    <div className="spec-value mono">{formatKm(bike.nextServiceDueKm)}</div>
                  </div>
                </div>
              </div>

              <div className="detail-section">
                <h3 className="detail-section-title">Services Needed</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
                  {bike.servicesNeeded.map((srv) => (
                    <span
                      key={srv}
                      className="service-chip"
                      style={{ padding: '6px 11px', fontSize: '0.8rem' }}
                    >
                      {srv}
                    </span>
                  ))}
                </div>
                <div className="spec-grid">
                  <div className="spec-item">
                    <div className="spec-label">Estimated Service Cost</div>
                    <div className="spec-value mono">{formatINR(bike.estimatedCost)}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Assigned Mechanic</div>
                    <div className="spec-value">{bike.assignedMechanicName || 'Unassigned'}</div>
                  </div>
                </div>
              </div>

              <div className="detail-section">
                <h3 className="detail-section-title">Bike Specifications</h3>
                <div className="spec-grid">
                  <div className="spec-item">
                    <div className="spec-label">Odometer Reading</div>
                    <div className="spec-value mono">{formatKm(bike.odometerKm)}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Fuel Type</div>
                    <div className="spec-value">{bike.fuelType}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Engine Number</div>
                    <div className="spec-value mono">{bike.engineNumber || '—'}</div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Chassis / VIN</div>
                    <div className="spec-value mono">{bike.chassisNumber || '—'}</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'overview' && editing && (
            <form onSubmit={handleSaveEdit}>
              <div className="form-section-title">Bike Details</div>
              <div className="form-grid">
                <div className="md-field">
                  <input
                    id="edit-reg"
                    className="md-input mono"
                    placeholder=" "
                    value={formState.registrationNumber}
                    onChange={(e) =>
                      setFormState({ ...formState, registrationNumber: e.target.value.toUpperCase() })
                    }
                    required
                  />
                  <label className="md-label" htmlFor="edit-reg">Registration Number</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-model"
                    className="md-input"
                    placeholder=" "
                    value={formState.model}
                    onChange={(e) => setFormState({ ...formState, model: e.target.value })}
                    required
                  />
                  <label className="md-label" htmlFor="edit-model">Model</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-odo"
                    type="number"
                    className="md-input"
                    placeholder=" "
                    value={formState.odometerKm}
                    onChange={(e) =>
                      setFormState({ ...formState, odometerKm: Number(e.target.value) || 0 })
                    }
                  />
                  <label className="md-label" htmlFor="edit-odo">Odometer (km)</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-cost"
                    type="number"
                    className="md-input"
                    placeholder=" "
                    value={formState.estimatedCost}
                    onChange={(e) =>
                      setFormState({ ...formState, estimatedCost: Number(e.target.value) || 0 })
                    }
                  />
                  <label className="md-label" htmlFor="edit-cost">Estimated Cost (₹)</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-mech"
                    className="md-input"
                    placeholder=" "
                    value={formState.assignedMechanicName}
                    onChange={(e) =>
                      setFormState({ ...formState, assignedMechanicName: e.target.value })
                    }
                  />
                  <label className="md-label" htmlFor="edit-mech">Assigned Mechanic</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-color"
                    className="md-input"
                    placeholder=" "
                    value={formState.color}
                    onChange={(e) => setFormState({ ...formState, color: e.target.value })}
                  />
                  <label className="md-label" htmlFor="edit-color">Color</label>
                </div>
              </div>

              <div className="form-section-title">Key Dates</div>
              <div className="form-grid">
                <div className="md-field">
                  <input
                    id="edit-purchase"
                    type="date"
                    className="md-input"
                    value={formState.purchaseDate}
                    onChange={(e) => setFormState({ ...formState, purchaseDate: e.target.value })}
                    required
                  />
                  <label className="md-label md-label-float" htmlFor="edit-purchase">Purchase Date</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-next-due"
                    type="date"
                    className="md-input"
                    value={formState.nextServiceDueDate}
                    onChange={(e) =>
                      setFormState({ ...formState, nextServiceDueDate: e.target.value })
                    }
                    required
                  />
                  <label className="md-label md-label-float" htmlFor="edit-next-due">Next Service Due Date</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-warranty"
                    type="date"
                    className="md-input"
                    value={formState.warrantyUntil}
                    onChange={(e) => setFormState({ ...formState, warrantyUntil: e.target.value })}
                  />
                  <label className="md-label md-label-float" htmlFor="edit-warranty">Warranty Until</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-insurance"
                    type="date"
                    className="md-input"
                    value={formState.insuranceUntil}
                    onChange={(e) => setFormState({ ...formState, insuranceUntil: e.target.value })}
                  />
                  <label className="md-label md-label-float" htmlFor="edit-insurance">Insurance Until</label>
                </div>
              </div>

              <div className="form-section-title">Owner Contact</div>
              <div className="form-grid">
                <div className="md-field">
                  <input
                    id="edit-owner-name"
                    className="md-input"
                    placeholder=" "
                    value={formState.ownerName}
                    onChange={(e) => setFormState({ ...formState, ownerName: e.target.value })}
                    required
                  />
                  <label className="md-label" htmlFor="edit-owner-name">Owner Name</label>
                </div>
                <div className="md-field">
                  <input
                    id="edit-owner-phone"
                    className="md-input"
                    placeholder=" "
                    value={formState.ownerPhone}
                    onChange={(e) => setFormState({ ...formState, ownerPhone: e.target.value })}
                    required
                  />
                  <label className="md-label" htmlFor="edit-owner-phone">Owner Phone</label>
                </div>
                <div className="md-field full">
                  <input
                    id="edit-owner-email"
                    type="email"
                    className="md-input"
                    placeholder=" "
                    value={formState.ownerEmail}
                    onChange={(e) => setFormState({ ...formState, ownerEmail: e.target.value })}
                  />
                  <label className="md-label" htmlFor="edit-owner-email">Owner Email</label>
                </div>
                <div className="md-field full">
                  <input
                    id="edit-owner-address"
                    className="md-input"
                    placeholder=" "
                    value={formState.ownerAddress}
                    onChange={(e) => setFormState({ ...formState, ownerAddress: e.target.value })}
                  />
                  <label className="md-label" htmlFor="edit-owner-address">Address</label>
                </div>
              </div>

              <div className="form-section-title">Services Needed</div>
              <div className="chip-selector" style={{ marginBottom: 12 }}>
                {COMMON_SERVICES.map((srv) => (
                  <button
                    key={srv}
                    type="button"
                    className={`chip-option ${formState.servicesNeeded.includes(srv) ? 'selected' : ''}`}
                    onClick={() => toggleServiceItem(srv)}
                  >
                    {srv}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 18, alignItems: 'center' }}>
                <div className="md-field" style={{ flex: 1 }}>
                  <input
                    id="edit-custom-service"
                    className="md-input"
                    placeholder=" "
                    value={customService}
                    onChange={(e) => setCustomService(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomService();
                      }
                    }}
                  />
                  <label className="md-label" htmlFor="edit-custom-service">Add custom service item</label>
                </div>
                <button type="button" className="btn btn-secondary" onClick={addCustomService}>
                  Add
                </button>
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFormState(bike);
                    setEditing(false);
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {tab === 'owner' && (
            <>
              <div className="owner-card">
                <div className="owner-card-head">
                  <h3 className="owner-card-name">{bike.ownerName}</h3>
                  <span className="role-badge role-mechanic">Registered Owner</span>
                </div>
                <div className="owner-contact-row">
                  <IconPhone size={15} />
                  <span className="mono">{bike.ownerPhone}</span>
                </div>
                <div className="owner-contact-row">
                  <IconMail size={15} />
                  <span>{bike.ownerEmail || 'No email provided'}</span>
                </div>
                <div className="owner-contact-row" style={{ alignItems: 'flex-start' }}>
                  <IconCalendar size={15} />
                  <span>{bike.ownerAddress || 'No address on file'}</span>
                </div>

                <div className="contact-actions">
                  <a href={`tel:${bike.ownerPhone.replace(/\s+/g, '')}`} className="btn btn-secondary btn-sm">
                    <IconPhone size={14} />
                    <span>Call Owner</span>
                  </a>
                  {bike.ownerEmail && (
                    <a
                      href={`mailto:${bike.ownerEmail}?subject=${encodeURIComponent(
                        `Handa Bikes Service Reminder — ${bike.registrationNumber}`
                      )}`}
                      className="btn btn-secondary btn-sm"
                    >
                      <IconMail size={14} />
                      <span>Email Owner</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="detail-section" style={{ marginTop: 22 }}>
                <h3 className="detail-section-title">Service Reminder Status</h3>
                <div className="spec-grid" style={{ marginBottom: 14 }}>
                  <div className="spec-item">
                    <div className="spec-label">Current Reminder State</div>
                    <div className="spec-value" style={{ marginTop: 6 }}>
                      <span className={`reminder-pill reminder-${reminder.state}`}>
                        {reminder.label}
                      </span>
                    </div>
                  </div>
                  <div className="spec-item">
                    <div className="spec-label">Last Reminded</div>
                    <div className="spec-value">
                      {bike.lastReminderAt ? formatDateTime(bike.lastReminderAt) : 'Not reminded yet'}
                    </div>
                  </div>
                </div>

                {bike.reminderNote && (
                  <div className="alert-banner alert-info">
                    <span>Latest note: {bike.reminderNote}</span>
                  </div>
                )}

                {allowRemind ? (
                  <form onSubmit={handleRemindSubmit} className="inline-add-box">
                    <div className="md-field" style={{ marginBottom: 12 }}>
                      <textarea
                        id="remind-note"
                        className="md-input md-textarea"
                        placeholder=" "
                        value={reminderNote}
                        onChange={(e) => setReminderNote(e.target.value)}
                      />
                      <label className="md-label" htmlFor="remind-note">Log Reminder Follow-Up</label>
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={sendingReminder}
                    >
                      {sendingReminder ? (
                        'Logging…'
                      ) : (
                        <>
                          <IconBell size={14} />
                          <span>{bike.reminderSent ? 'Send Follow-Up Reminder' : 'Mark Owner Reminded'}</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                    Only Editors and Managers can dispatch and log service reminders.
                  </p>
                )}
              </div>
            </>
          )}

          {tab === 'history' && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 16,
                }}
              >
                <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  Full lifecycle from purchase date through every service &amp; reminder.
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowAddLog((v) => !v)}
                >
                  <IconPlus size={14} />
                  <span>{showAddLog ? 'Close Form' : 'Add Entry'}</span>
                </button>
              </div>

              {showAddLog && (
                <form onSubmit={handleAddLog} className="inline-add-box">
                  <div className="form-grid" style={{ marginBottom: 12 }}>
                    <div className="md-field">
                      <select
                        id="log-type"
                        className="md-input md-select"
                        value={logType}
                        onChange={(e) => setLogType(e.target.value as LogType)}
                      >
                        <option value="service">Periodic Service</option>
                        <option value="repair">Repair / Part Replacement</option>
                        <option value="inspection">Inspection</option>
                        <option value="reminder">Reminder Note</option>
                        <option value="purchase">Purchase / Ownership</option>
                      </select>
                      <label className="md-label md-label-float" htmlFor="log-type">Event Type</label>
                    </div>
                    <div className="md-field">
                      <input
                        id="log-date"
                        type="date"
                        className="md-input"
                        value={logDate}
                        onChange={(e) => setLogDate(e.target.value)}
                        required
                      />
                      <label className="md-label md-label-float" htmlFor="log-date">Date</label>
                    </div>
                    <div className="md-field full">
                      <input
                        id="log-title"
                        className="md-input"
                        placeholder=" "
                        value={logTitle}
                        onChange={(e) => setLogTitle(e.target.value)}
                        required
                      />
                      <label className="md-label" htmlFor="log-title">Title</label>
                    </div>
                    <div className="md-field full">
                      <textarea
                        id="log-desc"
                        className="md-input md-textarea"
                        placeholder=" "
                        value={logDesc}
                        onChange={(e) => setLogDesc(e.target.value)}
                        required
                      />
                      <label className="md-label" htmlFor="log-desc">Description</label>
                    </div>
                    <div className="md-field">
                      <input
                        id="log-odo"
                        type="number"
                        className="md-input"
                        placeholder=" "
                        value={logOdo}
                        onChange={(e) => setLogOdo(e.target.value)}
                      />
                      <label className="md-label" htmlFor="log-odo">Odometer (km)</label>
                    </div>
                    <div className="md-field">
                      <input
                        id="log-cost"
                        type="number"
                        className="md-input"
                        placeholder=" "
                        value={logCost}
                        onChange={(e) => setLogCost(e.target.value)}
                      />
                      <label className="md-label" htmlFor="log-cost">Cost (₹)</label>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowAddLog(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingLog}>
                      <IconCheck size={14} />
                      <span>{savingLog ? 'Saving…' : 'Save Entry'}</span>
                    </button>
                  </div>
                </form>
              )}

              {loadingLogs ? (
                <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--ink-muted)' }}>
                  Loading vehicle history…
                </div>
              ) : logs.length === 0 ? (
                <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--ink-muted)' }}>
                  No history records found for this bike yet.
                </div>
              ) : (
                <div className="timeline">
                  {logs.map((entry) => (
                    <div key={entry.id} className="timeline-item">
                      <div className={`timeline-dot type-${entry.type}`} />
                      <div className="timeline-card">
                        <div className="timeline-head">
                          <div className="timeline-title">{entry.title}</div>
                          <div className="timeline-date">{formatDate(entry.date)}</div>
                        </div>
                        <p className="timeline-desc">{entry.description}</p>
                        {entry.servicesPerformed && entry.servicesPerformed.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                            {entry.servicesPerformed.map((s) => (
                              <span key={s} className="service-chip">
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="timeline-meta">
                          <span>By {entry.performedBy}</span>
                          {entry.odometerKm > 0 && (
                            <span className="mono">{formatKm(entry.odometerKm)}</span>
                          )}
                          {entry.cost > 0 && (
                            <span className="mono" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                              {formatINR(entry.cost)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
