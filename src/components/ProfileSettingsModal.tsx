'use client';

import React, { useRef, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { getAuthHeader } from '@/lib/firebase-client';
import { ROLE_META, type UserProfile } from '@/lib/types';
import { IconX } from './Icons';

interface ProfileSettingsModalProps {
  firebaseUser: User;
  profile: UserProfile;
  onClose: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (message: string, variant?: 'default' | 'success' | 'error') => void;
}

function resizeImageToDataUrl(file: File, maxSize = 220): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export default function ProfileSettingsModal({
  firebaseUser,
  profile,
  onClose,
  onProfileUpdated,
  onToast,
}: ProfileSettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [photoURL, setPhotoURL] = useState(profile.photoURL || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const hasPasswordProvider = firebaseUser.providerData.some(
    (p) => p.providerId === 'password'
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  async function handlePhotoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    if (!file.type.startsWith('image/')) {
      setProfileError('Please choose an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file, 220);
      setPhotoURL(dataUrl);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    const cleanedName = displayName.trim();
    if (!cleanedName) {
      setProfileError('Full name is required.');
      return;
    }

    setSavingProfile(true);
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/users/me', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          displayName: cleanedName,
          photoURL: photoURL.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile.');

      // Sync displayName (and http/https photoURL if not a data URL) to Firebase Auth
      const authPhoto = photoURL.trim().startsWith('http') ? photoURL.trim() : undefined;
      await updateProfile(firebaseUser, {
        displayName: cleanedName,
        ...(authPhoto !== undefined ? { photoURL: authPhoto } : {}),
      });

      onProfileUpdated(data.user as UserProfile);
      onToast('Profile information updated.', 'success');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);

    if (hasPasswordProvider && !currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const email = firebaseUser.email;
      if (!email) throw new Error('Account email is unavailable.');

      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(email, currentPassword);
        await reauthenticateWithCredential(firebaseUser, cred);
        await updatePassword(firebaseUser, newPassword);
      } else {
        const cred = EmailAuthProvider.credential(email, newPassword);
        await linkWithCredential(firebaseUser, cred);
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast(
        hasPasswordProvider ? 'Password updated successfully.' : 'Password added to your account.',
        'success'
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg =
        code === 'auth/wrong-password' || code === 'auth/invalid-credential'
          ? 'Current password is incorrect.'
          : code === 'auth/weak-password'
            ? 'New password must be at least 6 characters long.'
            : code === 'auth/requires-recent-login'
              ? 'For security, please sign out and sign in again before changing your password.'
              : err instanceof Error
                ? err.message
                : 'Unable to update password.';
      setPasswordError(msg);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Profile and Password Settings"
    >
      <div className="modal modal-sm">
        <div className="modal-header">
          <h2 className="modal-title">Profile &amp; Security</h2>
          <button type="button" className="icon-btn" aria-label="Close modal" onClick={onClose}>
            <IconX size={18} />
          </button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleSaveProfile} style={{ marginBottom: 22 }}>
            <div className="form-section-title" style={{ marginTop: 0 }}>
              Profile Information &amp; Photo
            </div>

            {profileError && (
              <div className="alert-banner alert-error" role="alert">
                <span>{profileError}</span>
              </div>
            )}

            <div className="profile-photo-row">
              {photoURL ? (
                <img src={photoURL} alt={displayName || profile.email} className="profile-avatar-lg" />
              ) : (
                <div className="profile-avatar-lg">
                  {(displayName || profile.email).charAt(0).toUpperCase()}
                </div>
              )}

              <div className="profile-photo-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handlePhotoFileChange}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={savingProfile}
                  >
                    Upload Photo
                  </button>
                  {photoURL && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setPhotoURL('')}
                      disabled={savingProfile}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                  Role: <strong>{ROLE_META[profile.role].label}</strong> · {profile.email}
                </div>
              </div>
            </div>

            <div className="form-grid" style={{ marginBottom: 14 }}>
              <div className="md-field full">
                <input
                  id="profile-name"
                  className="md-input"
                  placeholder=" "
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={120}
                  disabled={savingProfile}
                  required
                />
                <label className="md-label" htmlFor="profile-name">
                  Full Name *
                </label>
              </div>
              <div className="md-field full">
                <input
                  id="profile-photo-url"
                  className="md-input"
                  placeholder=" "
                  value={photoURL.startsWith('data:') ? '' : photoURL}
                  onChange={(e) => setPhotoURL(e.target.value)}
                  disabled={savingProfile}
                />
                <label className="md-label" htmlFor="profile-photo-url">
                  {photoURL.startsWith('data:')
                    ? 'Uploaded Photo Active (or paste new URL)'
                    : 'Photo URL (optional)'}
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>
                {savingProfile ? 'Saving Profile…' : 'Save Profile'}
              </button>
            </div>
          </form>

          <form onSubmit={handleChangePassword} className="inline-add-box">
            <div className="form-section-title" style={{ marginTop: 0 }}>
              {hasPasswordProvider ? 'Change Password' : 'Create Account Password'}
            </div>

            {passwordError && (
              <div className="alert-banner alert-error" role="alert">
                <span>{passwordError}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 14 }}>
              {hasPasswordProvider && (
                <div className="md-field">
                  <input
                    id="pw-current"
                    type={showPasswords ? 'text' : 'password'}
                    className="md-input md-input-pw"
                    placeholder=" "
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    disabled={savingPassword}
                    required
                  />
                  <label className="md-label" htmlFor="pw-current">
                    Current Password
                  </label>
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPasswords((v) => !v)}
                  >
                    {showPasswords ? 'Hide' : 'Show'}
                  </button>
                </div>
              )}

              <div className="md-field">
                <input
                  id="pw-new"
                  type={showPasswords ? 'text' : 'password'}
                  className="md-input md-input-pw"
                  placeholder=" "
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  disabled={savingPassword}
                  required
                />
                <label className="md-label" htmlFor="pw-new">
                  New Password (min. 6 chars)
                </label>
                {!hasPasswordProvider && (
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPasswords((v) => !v)}
                  >
                    {showPasswords ? 'Hide' : 'Show'}
                  </button>
                )}
              </div>

              <div className="md-field">
                <input
                  id="pw-confirm"
                  type={showPasswords ? 'text' : 'password'}
                  className="md-input"
                  placeholder=" "
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  disabled={savingPassword}
                  required
                />
                <label className="md-label" htmlFor="pw-confirm">
                  Confirm New Password
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingPassword}>
                {savingPassword
                  ? 'Updating…'
                  : hasPasswordProvider
                    ? 'Update Password'
                    : 'Set Password'}
              </button>
            </div>
          </form>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
