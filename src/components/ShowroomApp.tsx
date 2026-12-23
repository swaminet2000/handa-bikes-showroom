'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import { auth, getAuthHeader } from '@/lib/firebase-client';
import {
  canAddBike,
  canManageRoles,
  getReminderState,
  ROLE_META,
  type BikeRecord,
  type ServiceLog,
  type ServiceStatus,
  type UserProfile,
  type UserRole,
} from '@/lib/types';
import LoginView from './LoginView';
import DashboardView, { type ActivityItem } from './DashboardView';
import BikeTable from './BikeTable';
import BikeDetailDrawer from './BikeDetailDrawer';
import AddBikeModal from './AddBikeModal';
import TeamRolesModal from './TeamRolesModal';
import ProfileSettingsModal from './ProfileSettingsModal';
import {
  IconBell,
  IconBrandMark,
  IconLogOut,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUsers,
  IconX,
} from './Icons';

type FilterTab = 'all' | 'pending' | 'in_progress' | 'done' | 'reminder';
type AppView = 'dashboard' | 'bookings';

interface ToastItem {
  id: number;
  message: string;
  variant: 'default' | 'success' | 'error';
}

async function readJsonResponse(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default function ShowroomApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [bikes, setBikes] = useState<BikeRecord[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [bikesLoading, setBikesLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');

  const [selectedBikeId, setSelectedBikeId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BikeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyBikeId, setBusyBikeId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (message: string, variant: 'default' | 'success' | 'error' = 'default') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, message, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const refreshActivities = useCallback(async () => {
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/activities', { headers });
      const data = await readJsonResponse(res);
      if (res.ok && Array.isArray(data.activities)) {
        setActivities(data.activities as ActivityItem[]);
      }
    } catch {
      // Ignore background refresh error
    }
  }, []);

  // Sync Firebase Auth state & load bikes from backend API once authenticated
  useEffect(() => {
    let active = true;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setProfile(null);
        setBikes([]);
        setActivities([]);
        setSelectedBikeId(null);
        return;
      }

      setSessionLoading(true);
      setAuthError(null);
      try {
        let pendingName: string | undefined;
        let selectedRole: string | undefined;
        try {
          const storedName = window.sessionStorage.getItem('handa_pending_name');
          if (storedName) {
            pendingName = storedName;
            window.sessionStorage.removeItem('handa_pending_name');
          }
          const storedRole = window.sessionStorage.getItem('handa_selected_role');
          if (storedRole) {
            selectedRole = storedRole;
            window.sessionStorage.removeItem('handa_selected_role');
          }
        } catch {
          // Ignore storage errors
        }

        const sessionPayload: Record<string, string> = {};
        if (pendingName) sessionPayload.displayName = pendingName;
        if (selectedRole) sessionPayload.role = selectedRole;

        const token = await user.getIdToken();
        const res = await fetch('/api/auth/session', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: Object.keys(sessionPayload).length > 0 ? JSON.stringify(sessionPayload) : undefined,
        });
        const data = await readJsonResponse(res);
        if (!res.ok) {
          throw new Error(
            (typeof data.error === 'string' && data.error) ||
              `Could not start showroom session (HTTP ${res.status}).`
          );
        }
        if (!data.profile) {
          throw new Error('Showroom session response was incomplete. Please try again.');
        }
        const loadedProfile: UserProfile = data.profile as UserProfile;
        if (!active) return;
        setProfile(loadedProfile);

        if (loadedProfile.role === 'pending') {
          setBikes([]);
          setActivities([]);
          setBikesLoading(false);
          return;
        }

        setBikesLoading(true);
        const [bikesRes, actRes] = await Promise.all([
          fetch('/api/bikes', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          }),
          fetch('/api/activities', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          }),
        ]);
        const bikesData = await readJsonResponse(bikesRes);
        const actData = await readJsonResponse(actRes);
        if (!bikesRes.ok) {
          throw new Error(
            (typeof bikesData.error === 'string' && bikesData.error) ||
              `Unable to load bikes (HTTP ${bikesRes.status}).`
          );
        }
        if (!active) return;
        setBikes(Array.isArray(bikesData.bikes) ? (bikesData.bikes as BikeRecord[]) : []);
        setActivities(
          actRes.ok && Array.isArray(actData.activities)
            ? (actData.activities as ActivityItem[])
            : []
        );
        setBikesLoading(false);
      } catch (err) {
        if (!active) return;
        setBikesLoading(false);
        const msg = err instanceof Error ? err.message : 'Unable to connect to showroom backend.';
        setAuthError(msg);
      } finally {
        if (active) setSessionLoading(false);
      }
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  const effectiveRole: UserRole = profile?.role || 'mechanic';

  const counts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let done = 0;
    let reminder = 0;
    for (const bike of bikes) {
      if (bike.serviceStatus === 'pending') pending += 1;
      else if (bike.serviceStatus === 'in_progress') inProgress += 1;
      else if (bike.serviceStatus === 'done') done += 1;
      if (getReminderState(bike).needsReminder) reminder += 1;
    }
    return { total: bikes.length, pending, inProgress, done, reminder };
  }, [bikes]);

  const selectedBike = useMemo(
    () => (selectedBikeId ? bikes.find((b) => b.id === selectedBikeId) || null : null),
    [bikes, selectedBikeId]
  );

  const filteredBikes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bikes.filter((bike) => {
      if (filterTab === 'pending' && bike.serviceStatus !== 'pending') return false;
      if (filterTab === 'in_progress' && bike.serviceStatus !== 'in_progress') return false;
      if (filterTab === 'done' && bike.serviceStatus !== 'done') return false;
      if (filterTab === 'reminder' && !getReminderState(bike).needsReminder) return false;

      if (!q) return true;
      const haystack = [
        bike.registrationNumber,
        bike.model,
        bike.brand,
        bike.ownerName,
        bike.ownerPhone,
        bike.assignedMechanicName,
        ...bike.servicesNeeded,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bikes, filterTab, search]);

  async function handleStatusChange(
    bike: BikeRecord,
    nextStatus: ServiceStatus,
    note?: string
  ) {
    setBusyBikeId(bike.id);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`/api/bikes/${bike.id}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ serviceStatus: nextStatus, note }),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) {
        throw new Error(
          (typeof data.error === 'string' && data.error) ||
            `Could not update status (HTTP ${res.status}).`
        );
      }
      setBikes((prev) => prev.map((b) => (b.id === bike.id ? (data.bike as BikeRecord) : b)));
      pushToast(`${bike.registrationNumber} marked ${nextStatus.replace('_', ' ')}.`, 'success');
      refreshActivities();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusyBikeId(null);
    }
  }

  async function handleSendReminder(
    bike: BikeRecord,
    note?: string
  ): Promise<ServiceLog | null> {
    setBusyBikeId(bike.id);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`/api/bikes/${bike.id}/reminder`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ note }),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) {
        throw new Error(
          (typeof data.error === 'string' && data.error) ||
            `Failed to send reminder (HTTP ${res.status}).`
        );
      }
      setBikes((prev) => prev.map((b) => (b.id === bike.id ? (data.bike as BikeRecord) : b)));
      pushToast(`Reminder logged for ${bike.ownerName} (${bike.registrationNumber}).`, 'success');
      refreshActivities();
      return data.log as ServiceLog;
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Reminder failed.', 'error');
      return null;
    } finally {
      setBusyBikeId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`/api/bikes/${deleteTarget.id}`, {
        method: 'DELETE',
        headers,
      });
      const data = await readJsonResponse(res);
      if (!res.ok) {
        throw new Error(
          (typeof data.error === 'string' && data.error) ||
            `Failed to delete bike (HTTP ${res.status}).`
        );
      }
      setBikes((prev) => prev.filter((b) => b.id !== deleteTarget.id));
      if (selectedBikeId === deleteTarget.id) setSelectedBikeId(null);
      pushToast(`Deleted ${deleteTarget.registrationNumber}.`, 'success');
      setDeleteTarget(null);
      refreshActivities();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleResendVerification() {
    if (!firebaseUser) return;
    try {
      await sendEmailVerification(firebaseUser);
      pushToast(`Verification email sent to ${firebaseUser.email}.`, 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Unable to send verification email right now.',
        'error'
      );
    }
  }

  async function handleRefreshStatus() {
    if (!firebaseUser) {
      window.location.reload();
      return;
    }
    try {
      await firebaseUser.reload();
      await firebaseUser.getIdToken(true);
    } catch {
      // Proceed with reload
    }
    window.location.reload();
  }

  if (!authReady || (firebaseUser && sessionLoading && !profile)) {
    return (
      <div className="full-loading">
        <div className="spinner" />
        <span>Loading Handa Bikes Showroom…</span>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <LoginView
        onSignedIn={() => {}}
        authError={authError}
        setAuthError={setAuthError}
      />
    );
  }

  if (profile.role === 'pending') {
    return (
      <main className="full-loading" style={{ padding: 24 }}>
        <div
          className="modal modal-sm"
          style={{ maxWidth: 460, textAlign: 'center', padding: '32px 28px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <IconBrandMark size={40} />
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.38rem', fontWeight: 800 }}>
            Access Pending Manager Approval
          </h1>
          <p style={{ margin: '0 0 18px', fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
            You are signed in as <strong>{profile.email}</strong>. For customer privacy, showroom
            records are restricted to approved staff. Ask your Showroom Manager to assign you the{' '}
            <strong>Mechanic</strong>, <strong>Editor</strong>, or <strong>Manager</strong> role.
          </p>
          {!firebaseUser.emailVerified && (
            <div className="alert-banner alert-info" style={{ textAlign: 'left', marginBottom: 18 }}>
              <span>
                Your email is not verified yet. If you were pre-approved by a Manager, verify your
                email via the link sent to your inbox and click <strong>Refresh Status</strong>.
              </span>
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {!firebaseUser.emailVerified && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResendVerification}
              >
                Resend Verification Email
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleRefreshStatus}
            >
              Refresh Status
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSignOut}
            >
              <IconLogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const realIsManager = profile.role === 'manager';
  const roleMeta = ROLE_META[effectiveRole];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-left">
            <IconBrandMark size={30} />
            <div>
              <div className="brand-title">Handa Bikes Showroom</div>
              <div className="brand-sub">Servicing Bookings Console</div>
            </div>
          </div>

          <div className="topbar-right">
            <span className={`role-badge ${roleMeta.badgeClass}`}>
              {roleMeta.label}
            </span>

            {canManageRoles(effectiveRole) && (
              <button
                id="btn-team-roles"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowTeamModal(true)}
              >
                <IconUsers size={15} />
                <span>Team</span>
              </button>
            )}

            {canAddBike(effectiveRole) && (
              <button
                id="btn-add-bike"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowAddModal(true)}
              >
                <IconPlus size={15} />
                <span>Add Bike</span>
              </button>
            )}

            <div className="user-chip">
              <button
                id="btn-profile-settings"
                type="button"
                className="user-chip-btn"
                title="Edit profile, photo & password"
                onClick={() => setShowProfileModal(true)}
              >
                {profile.photoURL ? (
                  <img src={profile.photoURL} alt={profile.displayName} className="user-avatar" />
                ) : (
                  <div className="user-avatar">
                    {profile.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="user-name">{profile.displayName}</span>
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost"
                title="Sign out"
                aria-label="Sign out"
                onClick={handleSignOut}
              >
                <IconLogOut size={15} />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">
              {activeView === 'dashboard' ? 'Showroom Activity Dashboard' : 'Service Bay Bookings'}
            </h1>
            <p className="page-subtitle">
              {activeView === 'dashboard'
                ? 'Live overview of workshop check-ins, completed services, reminders, and upcoming due bikes.'
                : 'Click any bike row to inspect owner contact details, key dates, and full service history.'}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="filter-tabs" role="tablist" aria-label="Workspace view">
              <button
                id="view-tab-dashboard"
                type="button"
                role="tab"
                aria-selected={activeView === 'dashboard'}
                className={`filter-tab ${activeView === 'dashboard' ? 'active' : ''}`}
                onClick={() => setActiveView('dashboard')}
              >
                Activity Dashboard
              </button>
              <button
                id="view-tab-bookings"
                type="button"
                role="tab"
                aria-selected={activeView === 'bookings'}
                className={`filter-tab ${activeView === 'bookings' ? 'active' : ''}`}
                onClick={() => setActiveView('bookings')}
              >
                <span>All Bikes</span>
                <span className="filter-count">{counts.total}</span>
              </button>
            </div>
            {counts.reminder > 0 && (
              <button
                type="button"
                className="btn btn-remind"
                style={{ padding: '8px 14px', fontSize: '0.83rem' }}
                onClick={() => {
                  setFilterTab('reminder');
                  setActiveView('bookings');
                }}
              >
                <IconBell size={14} />
                <span>{counts.reminder} owner{counts.reminder === 1 ? '' : 's'} need reminder</span>
              </button>
            )}
          </div>
        </div>

        <section className="kpi-grid" aria-label="Service summary metrics">
          <button
            type="button"
            className={`kpi-card ${activeView === 'bookings' && filterTab === 'all' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('all');
              setActiveView('bookings');
            }}
          >
            <div className="kpi-label">
              <span>Total Bikes</span>
              <span className="kpi-dot dot-all" />
            </div>
            <div className="kpi-value">{counts.total}</div>
            <div className="kpi-meta">Registered showroom fleet</div>
          </button>

          <button
            type="button"
            className={`kpi-card ${activeView === 'bookings' && filterTab === 'pending' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('pending');
              setActiveView('bookings');
            }}
          >
            <div className="kpi-label">
              <span>Pending</span>
              <span className="kpi-dot dot-pending" />
            </div>
            <div className="kpi-value">{counts.pending}</div>
            <div className="kpi-meta">Awaiting service bay</div>
          </button>

          <button
            type="button"
            className={`kpi-card ${activeView === 'bookings' && filterTab === 'in_progress' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('in_progress');
              setActiveView('bookings');
            }}
          >
            <div className="kpi-label">
              <span>In Progress</span>
              <span className="kpi-dot dot-progress" />
            </div>
            <div className="kpi-value">{counts.inProgress}</div>
            <div className="kpi-meta">Active on workshop lift</div>
          </button>

          <button
            type="button"
            className={`kpi-card ${activeView === 'bookings' && filterTab === 'done' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('done');
              setActiveView('bookings');
            }}
          >
            <div className="kpi-label">
              <span>Done</span>
              <span className="kpi-dot dot-done" />
            </div>
            <div className="kpi-value">{counts.done}</div>
            <div className="kpi-meta">Ready or delivered</div>
          </button>

          <button
            type="button"
            className={`kpi-card kpi-reminder ${activeView === 'bookings' && filterTab === 'reminder' ? 'active' : ''}`}
            onClick={() => {
              setFilterTab('reminder');
              setActiveView('bookings');
            }}
          >
            <div className="kpi-label">
              <span>Needs Reminder</span>
              <span className="kpi-dot dot-reminder" />
            </div>
            <div className="kpi-value">{counts.reminder}</div>
            <div className="kpi-meta">Overdue or due within 7d</div>
          </button>
        </section>

        {activeView === 'dashboard' ? (
          <DashboardView
            bikes={bikes}
            activities={activities}
            loading={bikesLoading}
            counts={counts}
            onSelectBike={(bikeId) => setSelectedBikeId(bikeId)}
            onViewTable={() => setActiveView('bookings')}
          />
        ) : (
          <section className="table-card" aria-label="Bikes servicing list">
          <div className="toolbar">
            <div className="search-box">
              <IconSearch size={16} className="search-icon" />
              <input
                id="search-bikes"
                type="search"
                className="search-input"
                placeholder="Search bike number, model, owner, or service…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="filter-tabs" role="tablist" aria-label="Filter bikes">
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'all'}
                className={`filter-tab ${filterTab === 'all' ? 'active' : ''}`}
                onClick={() => setFilterTab('all')}
              >
                <span>All</span>
                <span className="filter-count">{counts.total}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'pending'}
                className={`filter-tab ${filterTab === 'pending' ? 'active' : ''}`}
                onClick={() => setFilterTab('pending')}
              >
                <span>Pending</span>
                <span className="filter-count">{counts.pending}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'in_progress'}
                className={`filter-tab ${filterTab === 'in_progress' ? 'active' : ''}`}
                onClick={() => setFilterTab('in_progress')}
              >
                <span>In Progress</span>
                <span className="filter-count">{counts.inProgress}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'done'}
                className={`filter-tab ${filterTab === 'done' ? 'active' : ''}`}
                onClick={() => setFilterTab('done')}
              >
                <span>Done</span>
                <span className="filter-count">{counts.done}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'reminder'}
                className={`filter-tab tab-remind ${filterTab === 'reminder' ? 'active' : ''}`}
                onClick={() => setFilterTab('reminder')}
              >
                <span>Remind</span>
                <span className="filter-count">{counts.reminder}</span>
              </button>
            </div>
          </div>

          {bikesLoading ? (
            <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--ink-muted)' }}>
              <div className="spinner" style={{ margin: '0 auto 12px' }} />
              <span>Loading bike service records…</span>
            </div>
          ) : (
            <BikeTable
              bikes={filteredBikes}
              selectedBikeId={selectedBikeId}
              effectiveRole={effectiveRole}
              busyBikeId={busyBikeId}
              onSelectBike={(bike) => setSelectedBikeId(bike.id)}
              onStatusChange={handleStatusChange}
              onQuickRemind={(bike) => handleSendReminder(bike)}
              onRequestDelete={(bike) => setDeleteTarget(bike)}
            />
          )}
        </section>
        )}
      </main>

      {selectedBike && (
        <BikeDetailDrawer
          bike={selectedBike}
          effectiveRole={effectiveRole}
          onClose={() => setSelectedBikeId(null)}
          onBikeUpdated={(updated) => {
            setBikes((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            refreshActivities();
          }}
          onRequestDelete={(bike) => setDeleteTarget(bike)}
          onStatusChange={handleStatusChange}
          onSendReminder={handleSendReminder}
          onToast={pushToast}
        />
      )}

      {showAddModal && (
        <AddBikeModal
          onClose={() => setShowAddModal(false)}
          onBikeCreated={(created) => {
            setBikes((prev) => [created, ...prev]);
            setShowAddModal(false);
            setSelectedBikeId(created.id);
            pushToast(`Added ${created.registrationNumber} to showroom.`, 'success');
            refreshActivities();
          }}
        />
      )}

      {showTeamModal && (
        <TeamRolesModal
          currentUserId={profile.uid}
          onClose={() => setShowTeamModal(false)}
          onRoleUpdated={(updated) => {
            if (updated.uid === profile.uid) setProfile(updated);
          }}
          onToast={pushToast}
        />
      )}

      {showProfileModal && firebaseUser && (
        <ProfileSettingsModal
          firebaseUser={firebaseUser}
          profile={profile}
          onClose={() => setShowProfileModal(false)}
          onProfileUpdated={(updated) => setProfile(updated)}
          onToast={pushToast}
        />
      )}

      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete bike"
        >
          <div className="modal modal-sm">
            <div className="modal-header">
              <h2 className="modal-title">Delete Bike Record?</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Cancel"
                onClick={() => setDeleteTarget(null)}
              >
                <IconX size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: '0 0 10px', fontSize: '0.92rem', color: 'var(--ink-secondary)' }}>
                This will permanently remove{' '}
                <strong className="mono">{deleteTarget.registrationNumber}</strong> (
                <strong>{deleteTarget.model}</strong>, owned by {deleteTarget.ownerName}) and all of
                its service history logs.
              </p>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--overdue-ink)' }}>
                This action cannot be undone.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                id="btn-confirm-delete"
                type="button"
                className="btn btn-primary"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                <IconTrash size={14} />
                <span>{deleting ? 'Deleting…' : 'Delete Bike'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div className="toast-container" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.variant}`}>
              <span>{t.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
