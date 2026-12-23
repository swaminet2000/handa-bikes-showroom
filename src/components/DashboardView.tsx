'use client';

import React, { useMemo } from 'react';
import {
  formatDateTime,
  formatINR,
  getReminderState,
  STATUS_META,
  type BikeRecord,
  type LogType,
  type ServiceLog,
} from '@/lib/types';

export interface ActivityItem extends ServiceLog {
  registrationNumber: string;
  bikeModel: string;
  ownerName: string;
}

interface DashboardViewProps {
  bikes: BikeRecord[];
  activities: ActivityItem[];
  loading: boolean;
  counts: {
    total: number;
    pending: number;
    inProgress: number;
    done: number;
    reminder: number;
  };
  onSelectBike: (bikeId: string) => void;
  onViewTable: () => void;
}

const TYPE_ORDER: { key: LogType; label: string; color: string }[] = [
  { key: 'service', label: 'Service', color: '#0f766e' },
  { key: 'status_change', label: 'Status Update', color: '#ff0066' },
  { key: 'repair', label: 'Repair', color: '#d97706' },
  { key: 'reminder', label: 'Reminder', color: '#2563eb' },
  { key: 'purchase', label: 'Purchase', color: '#7c3aed' },
  { key: 'inspection', label: 'Inspection', color: '#475569' },
];

export default function DashboardView({
  bikes,
  activities,
  loading,
  counts,
  onSelectBike,
  onViewTable,
}: DashboardViewProps) {
  const donutSegments = useMemo(() => {
    const total = Math.max(counts.total, 1);
    const radius = 52;
    const circumference = 2 * Math.PI * radius;

    const items = [
      { key: 'pending', label: 'Pending', count: counts.pending, color: '#64748b' },
      { key: 'in_progress', label: 'In Progress', count: counts.inProgress, color: '#f59e0b' },
      { key: 'done', label: 'Done', count: counts.done, color: '#0f766e' },
    ];

    let offset = 0;
    return items.map((item) => {
      const length = (item.count / total) * circumference;
      const seg = {
        ...item,
        pct: Math.round((item.count / total) * 100),
        dasharray: `${length} ${circumference}`,
        dashoffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [counts]);

  const activityByType = useMemo(() => {
    const map = new Map<LogType, number>();
    for (const act of activities) {
      map.set(act.type, (map.get(act.type) || 0) + 1);
    }
    const maxCount = Math.max(1, ...Array.from(map.values()));
    return TYPE_ORDER.map((t) => {
      const count = map.get(t.key) || 0;
      return {
        ...t,
        count,
        widthPct: Math.round((count / maxCount) * 100),
      };
    });
  }, [activities]);

  const workshopMetrics = useMemo(() => {
    let totalEstimated = 0;
    let activeEstimated = 0;
    for (const b of bikes) {
      const cost = Number(b.estimatedCost || 0);
      totalEstimated += cost;
      if (b.serviceStatus !== 'done') activeEstimated += cost;
    }
    const upToDate = Math.max(0, counts.total - counts.reminder);
    const healthPct = counts.total > 0 ? Math.round((upToDate / counts.total) * 100) : 100;
    return { totalEstimated, activeEstimated, upToDate, healthPct };
  }, [bikes, counts]);

  const dueQueue = useMemo(
    () =>
      bikes
        .filter((b) => b.serviceStatus !== 'done' || getReminderState(b).needsReminder)
        .slice(0, 6),
    [bikes]
  );

  return (
    <div className="dashboard-stack">
      {/* Charts & Analytics Row */}
      <section className="charts-grid" aria-label="Workshop charts and metrics">
        {/* Donut Chart: Service Status Distribution */}
        <div className="dashboard-card chart-card">
          <div className="dashboard-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="dashboard-card-title">Service Status Breakdown</h2>
              <p className="dashboard-card-sub">Current fleet distribution</p>
            </div>
          </div>
          <div className="donut-layout">
            <div className="donut-wrap" aria-hidden="true">
              <svg viewBox="0 0 132 132" className="donut-svg">
                <circle
                  cx="66"
                  cy="66"
                  r="52"
                  fill="none"
                  stroke="#eef0f6"
                  strokeWidth="16"
                />
                {counts.total > 0 &&
                  donutSegments.map((seg) => (
                    <circle
                      key={seg.key}
                      cx="66"
                      cy="66"
                      r="52"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="16"
                      strokeDasharray={seg.dasharray}
                      strokeDashoffset={seg.dashoffset}
                      strokeLinecap="butt"
                      transform="rotate(-90 66 66)"
                    />
                  ))}
              </svg>
              <div className="donut-center">
                <div className="donut-total">{counts.total}</div>
                <div className="donut-label">Bikes</div>
              </div>
            </div>

            <div className="donut-legend">
              {donutSegments.map((seg) => (
                <div key={seg.key} className="legend-row">
                  <span className="legend-dot" style={{ background: seg.color }} />
                  <span className="legend-name">{seg.label}</span>
                  <span className="legend-val">
                    {seg.count} ({seg.pct}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bar Chart: Activity Volume by Category */}
        <div className="dashboard-card chart-card">
          <div className="dashboard-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="dashboard-card-title">Activity Volume by Type</h2>
              <p className="dashboard-card-sub">Recent {activities.length} logged events</p>
            </div>
          </div>
          <div className="bar-chart">
            {activityByType.map((item) => (
              <div key={item.key} className="bar-row">
                <span className="bar-label">{item.label}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${item.count > 0 ? Math.max(8, item.widthPct) : 0}%`,
                      background: item.color,
                    }}
                  />
                </div>
                <span className="bar-count">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Workshop Value & Reminder Health */}
        <div className="dashboard-card chart-card">
          <div className="dashboard-card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="dashboard-card-title">Workshop &amp; Reminder Health</h2>
              <p className="dashboard-card-sub">Estimated service pipeline</p>
            </div>
          </div>
          <div className="health-metrics">
            <div className="health-stat">
              <span className="health-stat-label">Active Bay Pipeline</span>
              <span className="health-stat-value">{formatINR(workshopMetrics.activeEstimated)}</span>
            </div>
            <div className="health-stat">
              <span className="health-stat-label">Total Fleet Estimate</span>
              <span className="health-stat-value">{formatINR(workshopMetrics.totalEstimated)}</span>
            </div>
          </div>

          <div className="health-bar-block">
            <div className="health-bar-head">
              <span>Schedule On-Track</span>
              <strong>{workshopMetrics.healthPct}%</strong>
            </div>
            <div className="bar-track" style={{ height: 10 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${workshopMetrics.healthPct}%`,
                  background: 'linear-gradient(90deg, #ff0066, #0f766e)',
                }}
              />
            </div>
            <div className="health-bar-meta">
              {workshopMetrics.upToDate} up to date · {counts.reminder} need reminder
            </div>
          </div>
        </div>
      </section>

      {/* Active Workshop Queue Cards */}
      <section aria-label="Active workshop queue">
        <div className="section-bar">
          <div>
            <h2 className="dashboard-card-title">Active Workshop &amp; Due Queue</h2>
            <p className="dashboard-card-sub">
              Click any card to inspect bike specs, owner contact, and service history
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onViewTable}>
            View Full Table
          </button>
        </div>

        {loading ? (
          <div className="dashboard-card" style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
            Loading workshop queue…
          </div>
        ) : dueQueue.length === 0 ? (
          <div className="dashboard-card" style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
            All bikes are serviced and up to date.
          </div>
        ) : (
          <div className="queue-cards-grid">
            {dueQueue.map((bike) => {
              const rem = getReminderState(bike);
              const statusMeta = STATUS_META[bike.serviceStatus];
              return (
                <button
                  key={bike.id}
                  type="button"
                  className="queue-card"
                  onClick={() => onSelectBike(bike.id)}
                >
                  <div className="queue-card-top">
                    <span className="mono activity-plate">{bike.registrationNumber}</span>
                    <span className={`reminder-pill reminder-${rem.state}`}>{rem.label}</span>
                  </div>
                  <div className="queue-card-title">{bike.model}</div>
                  <div className="queue-card-owner">Owner: {bike.ownerName}</div>
                  <div className="queue-card-foot">
                    <span className={`status-pill ${statusMeta.className}`}>
                      {statusMeta.label}
                    </span>
                    <span className="queue-card-cost">{formatINR(bike.estimatedCost)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Table for All Showroom Activities */}
      <section aria-label="All showroom activities">
        <div className="section-bar">
          <div>
            <h2 className="dashboard-card-title">All Showroom Activities</h2>
            <p className="dashboard-card-sub">
              Click any activity row to inspect the bike&apos;s details and full service history
            </p>
          </div>
          <span className="filter-count">{activities.length} activities</span>
        </div>

        <div className="table-card">
          {loading ? (
            <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--ink-muted)' }}>
              <div className="spinner" style={{ margin: '0 auto 10px' }} />
              <span>Loading showroom activities…</span>
            </div>
          ) : activities.length === 0 ? (
            <div style={{ padding: '36px 16px', textAlign: 'center', color: 'var(--ink-muted)' }}>
              No showroom activities recorded yet.
            </div>
          ) : (
            <div className="table-scroll activities-table-scroll">
              <table className="bike-table activities-table">
                <thead>
                  <tr>
                    <th style={{ width: 132 }}>Type</th>
                    <th style={{ width: 155 }}>Bike</th>
                    <th>Activity &amp; Notes</th>
                    <th style={{ width: 165 }}>Performed By</th>
                    <th style={{ width: 96 }}>Cost</th>
                    <th style={{ width: 185 }}>Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((act) => (
                    <tr key={act.id} onClick={() => onSelectBike(act.bikeId)}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={`activity-type-pill type-${act.type}`}>
                          {act.type.replace('_', ' ')}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div className="mono activity-plate">
                          {act.registrationNumber}
                        </div>
                        {act.bikeModel && (
                          <div className="bike-model-meta">{act.bikeModel}</div>
                        )}
                      </td>
                      <td>
                        <div className="activity-title">{act.title}</div>
                        <div className="activity-desc">{act.description}</div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div className="owner-name">{act.performedBy}</div>
                        {act.ownerName && (
                          <div className="bike-model-meta">Owner: {act.ownerName}</div>
                        )}
                      </td>
                      <td className="mono" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {act.cost > 0 ? formatINR(act.cost) : '—'}
                      </td>
                      <td className="activity-time" style={{ whiteSpace: 'nowrap' }}>
                        {formatDateTime(act.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
