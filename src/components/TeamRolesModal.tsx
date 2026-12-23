'use client';

import React, { useEffect, useState } from 'react';
import { getAuthHeader } from '@/lib/firebase-client';
import { ROLE_META, type ActiveRole, type StaffInvite, type UserProfile, type UserRole } from '@/lib/types';
import { IconPlus, IconTrash, IconX } from './Icons';

interface TeamRolesModalProps {
  currentUserId: string;
  onClose: () => void;
  onRoleUpdated: (updated: UserProfile) => void;
  onToast: (message: string, variant?: 'default' | 'success' | 'error') => void;
}

export default function TeamRolesModal({
  currentUserId,
  onClose,
  onRoleUpdated,
  onToast,
}: TeamRolesModalProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ActiveRole>('mechanic');
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    let active = true;
    async function fetchUsers() {
      setLoading(true);
      setError(null);
      try {
        const headers = await getAuthHeader();
        const res = await fetch('/api/users', { headers });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load staff accounts.');
        if (active) {
          setUsers(Array.isArray(data.users) ? data.users : []);
          setInvites(Array.isArray(data.invites) ? data.invites : []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load staff list.');
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchUsers();
    return () => {
      active = false;
    };
  }, []);

  async function handleRoleChange(target: UserProfile, nextRole: UserRole) {
    setBusyKey(target.uid);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`/api/users/${target.uid}/role`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update role.');
      setUsers((prev) => prev.map((u) => (u.uid === target.uid ? data.user : u)));
      onRoleUpdated(data.user);
      onToast(`${target.displayName} is now ${ROLE_META[nextRole].label}.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Role update failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = inviteEmail.trim().toLowerCase();
    if (!cleaned) return;
    setInviting(true);
    setError(null);
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/users/invite', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: cleaned, role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send invite.');
      if (data.activatedExisting && data.user) {
        setUsers((prev) => prev.map((u) => (u.uid === data.user.uid ? data.user : u)));
        onToast(`${cleaned} updated to ${ROLE_META[inviteRole].label}.`, 'success');
      } else if (data.invite) {
        setInvites((prev) => [
          data.invite,
          ...prev.filter((inv) => inv.email !== data.invite.email),
        ]);
        onToast(`Pre-approved ${cleaned} as ${ROLE_META[inviteRole].label}.`, 'success');
      }
      setInviteEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed.');
    } finally {
      setInviting(false);
    }
  }

  async function handleRemoveInvite(email: string) {
    setBusyKey(email);
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`/api/users/invite?email=${encodeURIComponent(email)}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove invite.');
      }
      setInvites((prev) => prev.filter((inv) => inv.email !== email));
      onToast(`Removed pre-approval for ${email}.`, 'default');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove invite.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Team and Roles"
    >
      <div className="modal modal-sm">
        <div className="modal-header">
          <h2 className="modal-title">Team &amp; Role Access</h2>
          <button type="button" className="icon-btn" aria-label="Close modal" onClick={onClose}>
            <IconX size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: '0 0 14px', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
            New staff accounts are held in <strong>Pending Approval</strong> until you assign them
            a role or pre-approve their Google email below.
          </p>

          {error && (
            <div className="alert-banner alert-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleInviteSubmit} className="inline-add-box" style={{ marginBottom: 18 }}>
            <div className="form-section-title" style={{ marginTop: 0 }}>Pre-Approve Staff Email</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="md-field" style={{ flex: '1 1 200px' }}>
                <input
                  id="invite-email"
                  type="email"
                  className="md-input"
                  placeholder=" "
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
                <label className="md-label" htmlFor="invite-email">Staff Email</label>
              </div>
              <div className="md-field" style={{ width: 132 }}>
                <select
                  id="invite-role"
                  className="md-input md-select"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as ActiveRole)}
                >
                  <option value="mechanic">Mechanic</option>
                  <option value="editor">Editor</option>
                  <option value="manager">Manager</option>
                </select>
                <label className="md-label md-label-float" htmlFor="invite-role">Role</label>
              </div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={inviting}>
                <IconPlus size={14} />
                <span>{inviting ? 'Adding…' : 'Approve'}</span>
              </button>
            </div>
          </form>

          {invites.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <div className="form-section-title" style={{ marginTop: 0 }}>
                Pre-Approved Invites ({invites.length})
              </div>
              <div className="team-list">
                {invites.map((inv) => (
                  <div key={inv.email} className="team-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{inv.email}</div>
                      <div className="team-email">
                        Will join as <strong>{ROLE_META[inv.role].label}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger-ghost"
                      title={`Revoke invite for ${inv.email}`}
                      disabled={busyKey === inv.email}
                      onClick={() => handleRemoveInvite(inv.email)}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="form-section-title" style={{ marginTop: 0 }}>
            Registered Accounts ({users.length})
          </div>

          {loading ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-muted)' }}>
              Loading showroom team…
            </div>
          ) : (
            <div className="team-list">
              {users.map((member) => (
                <div key={member.uid} className="team-row">
                  <div className="team-info">
                    {member.photoURL ? (
                      <img src={member.photoURL} alt={member.displayName} className="user-avatar" />
                    ) : (
                      <div className="user-avatar">
                        {member.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.89rem' }}>
                        {member.displayName}
                        {member.uid === currentUserId && (
                          <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginLeft: 6 }}>
                            (You)
                          </span>
                        )}
                      </div>
                      <div className="team-email">{member.email}</div>
                    </div>
                  </div>

                  <select
                    aria-label={`Role for ${member.displayName}`}
                    className="form-select"
                    style={{ width: 146, padding: '6px 10px', fontSize: '0.82rem', fontWeight: 600 }}
                    value={member.role}
                    disabled={busyKey === member.uid}
                    onChange={(e) => handleRoleChange(member, e.target.value as UserRole)}
                  >
                    <option value="pending">Pending (No Access)</option>
                    <option value="mechanic">Mechanic</option>
                    <option value="editor">Editor</option>
                    <option value="manager">Manager</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
