'use client';

import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { auth } from '@/lib/firebase-client';
import { type ActiveRole } from '@/lib/types';
import { IconBrandMark, IconExternalLink, IconGoogle } from './Icons';
import LoginMotionLayer from './LoginMotionLayer';

interface LoginViewProps {
  onSignedIn: () => void;
  authError: string | null;
  setAuthError: (msg: string | null) => void;
}

type AuthMode = 'signin' | 'register';

function mapFirebaseAuthError(err: unknown, fallback: string): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/password authentication is not enabled in Firebase Authentication yet. Enable Email/Password in Firebase Console.';
    case 'auth/popup-blocked':
      return 'The sign-in popup was blocked by your browser. Allow popups or open this page in a standalone browser tab.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing login. Please try again.';
    case 'auth/unauthorized-domain':
      return 'This preview domain is not yet authorized for sign-in. Wait a moment and reload, or open the live showroom URL.';
    default:
      return err instanceof Error ? err.message : fallback;
  }
}

export default function LoginView({ onSignedIn, authError, setAuthError }: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [selectedRole, setSelectedRole] = useState<ActiveRole | ''>('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [signingIn, setSigningIn] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);
  const [standaloneHref, setStandaloneHref] = useState('#');
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.hostname === '127.0.0.1') {
      url.hostname = 'localhost';
      window.location.replace(url.toString());
      return;
    }
    setStandaloneHref(url.toString());
    try {
      const embedded = window.self !== window.top;
      setIsEmbedded(embedded);
      if (embedded) setShowOpenInBrowser(true);
    } catch {
      setIsEmbedded(true);
      setShowOpenInBrowser(true);
    }
  }, []);

  function switchMode(next: AuthMode) {
    setMode(next);
    setAuthError(null);
    setNotice(null);
    setPassword('');
    setConfirmPassword('');
  }

  async function handleEmailAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setNotice(null);

    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }

    if (mode === 'register') {
      if (!selectedRole) {
        setAuthError('Please select your role before registering.');
        return;
      }
      const cleanedName = fullName.trim();
      if (!cleanedName) {
        setAuthError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setAuthError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }

      setSigningIn(true);
      try {
        try {
          window.sessionStorage.setItem('handa_pending_name', cleanedName);
          window.sessionStorage.setItem('handa_selected_role', selectedRole);
        } catch {
          // Ignore storage unavailability
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanedEmail, password);
        await updateProfile(cred.user, { displayName: cleanedName });
        await cred.user.getIdToken(true);
        // Best-effort verification email so pre-invited staff can verify ownership
        sendEmailVerification(cred.user).catch(() => {});
        onSignedIn();
      } catch (err: unknown) {
        try {
          window.sessionStorage.removeItem('handa_pending_name');
          window.sessionStorage.removeItem('handa_selected_role');
        } catch {
          // Ignore
        }
        setAuthError(mapFirebaseAuthError(err, 'Unable to create account right now. Please try again.'));
      } finally {
        setSigningIn(false);
      }
      return;
    }

    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    setSigningIn(true);
    try {
      try {
        window.sessionStorage.removeItem('handa_selected_role');
      } catch {
        // Ignore storage unavailability
      }
      await signInWithEmailAndPassword(auth, cleanedEmail, password);
      onSignedIn();
    } catch (err: unknown) {
      setAuthError(mapFirebaseAuthError(err, 'Unable to sign in right now. Please try again.'));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleForgotPassword() {
    setAuthError(null);
    setNotice(null);
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setAuthError('Enter your email address above first, then click "Forgot password?".');
      return;
    }
    setSigningIn(true);
    try {
      await sendPasswordResetEmail(auth, cleanedEmail);
      setNotice(`Password reset link sent to ${cleanedEmail}. Check your inbox.`);
    } catch (err: unknown) {
      setAuthError(mapFirebaseAuthError(err, 'Could not send password reset email.'));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleGoogleSignIn() {
    setAuthError(null);
    setNotice(null);
    if (mode === 'register' && !selectedRole) {
      setAuthError('Please select your role before registering.');
      return;
    }
    setSigningIn(true);
    try {
      const url = new URL(window.location.href);
      if (url.hostname === '127.0.0.1') {
        url.hostname = 'localhost';
        window.location.replace(url.toString());
        return;
      }
      try {
        if (mode === 'register' && selectedRole) {
          window.sessionStorage.setItem('handa_selected_role', selectedRole);
        } else {
          window.sessionStorage.removeItem('handa_selected_role');
        }
      } catch {
        // Ignore storage unavailability
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      onSignedIn();
    } catch (err: unknown) {
      try {
        window.sessionStorage.removeItem('handa_selected_role');
      } catch {
        // Ignore
      }
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowOpenInBrowser(true);
      }
      setAuthError(mapFirebaseAuthError(err, 'Unable to sign in right now. Please try again.'));
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <main className="login-shell">
      <LoginMotionLayer />
      <div className="login-ambient" aria-hidden="true">
        <span className="login-particle login-particle-1" />
        <span className="login-particle login-particle-2" />
        <span className="login-particle login-particle-3" />
        <span className="login-particle login-particle-4" />
        <span className="login-particle login-particle-5" />

        <div className="login-float-badge login-float-tl">
          <span className="login-live-dot" />
          <span>Live Workshop Bay</span>
        </div>
        <div className="login-float-badge login-float-tr">
          <span className="login-pink-dot" />
          <span>Real-Time Job Cards</span>
        </div>
        <div className="login-float-badge login-float-bl">
          <span className="login-amber-dot" />
          <span>Service Due Reminders</span>
        </div>
        <div className="login-float-badge login-float-br">
          <span className="login-cyan-dot" />
          <span>Full Vehicle History</span>
        </div>
      </div>

      <section className="login-hero" aria-label="Handa Bikes Showroom">
        <img
          src="/images/showroom-hero.jpg"
          alt="Handa Bikes Showroom flagship floor and glass service bay"
          className="login-hero-img"
        />
        <div className="login-hero-overlay" />
        <div className="login-hero-content">
          <div className="login-hero-brand">
            <IconBrandMark size={34} />
            <div>
              <div className="brand-title light">Handa Bikes</div>
              <div className="brand-sub light">Showroom &amp; Service Center</div>
            </div>
          </div>
          <div className="login-hero-copy">
            <h2>Every service bay, booking, and bike record in one clear view.</h2>
            <p>
              Track servicing status from check-in to delivery, remind owners before due dates slip,
              and open full purchase-to-service histories on click.
            </p>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-mobile-brand">
            <IconBrandMark size={30} />
            <span className="brand-title">Handa Bikes Showroom</span>
          </div>

          <h1 className="login-title">
            {mode === 'signin' ? 'Staff Sign In' : 'Create Staff Account'}
          </h1>
          <p className="login-subtitle">
            {mode === 'signin'
              ? 'Sign in with your email and password or showroom Google account.'
              : 'Register with your email ID and create a password to access the showroom.'}
          </p>

          <div className="login-tabs" role="tablist" aria-label="Authentication mode">
            <button
              id="tab-signin"
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`login-tab ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => switchMode('signin')}
              disabled={signingIn}
            >
              Login
            </button>
            <button
              id="tab-register"
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`login-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
              disabled={signingIn}
            >
              Register
            </button>
          </div>

          {authError && (
            <div className="alert-banner alert-error" role="alert">
              <span>{authError}</span>
            </div>
          )}

          {notice && (
            <div className="alert-banner alert-info" role="status">
              <span>{notice}</span>
            </div>
          )}

          <form className="login-form" onSubmit={handleEmailAuthSubmit} noValidate>
            {mode === 'register' && (
              <>
                <div className="md-field">
                  <select
                    id="auth-role"
                    className="md-input md-select"
                    value={selectedRole}
                    onChange={(e) => {
                      setSelectedRole(e.target.value as ActiveRole | '');
                      if (authError === 'Please select your role before registering.') {
                        setAuthError(null);
                      }
                    }}
                    disabled={signingIn}
                    required
                  >
                    <option value="">Choose your role</option>
                    <option value="mechanic">Mechanic</option>
                    <option value="editor">Editor</option>
                    <option value="manager">Manager</option>
                  </select>
                  <label htmlFor="auth-role" className="md-label md-label-float">
                    Role
                  </label>
                </div>

                <div className="md-field">
                  <input
                    id="auth-name"
                    type="text"
                    className="md-input"
                    placeholder=" "
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                    maxLength={120}
                    disabled={signingIn}
                    required
                  />
                  <label htmlFor="auth-name" className="md-label">
                    Full Name
                  </label>
                </div>
              </>
            )}

            <div className="md-field">
              <input
                id="auth-email"
                type="email"
                className="md-input"
                placeholder=" "
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                maxLength={254}
                disabled={signingIn}
                required
              />
              <label htmlFor="auth-email" className="md-label">
                Email ID
              </label>
            </div>

            <div className="md-field">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                className="md-input md-input-pw"
                placeholder=" "
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                minLength={6}
                disabled={signingIn}
                required
              />
              <label htmlFor="auth-password" className="md-label">
                {mode === 'register' ? 'Create Password (min. 6 chars)' : 'Password'}
              </label>
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            {mode === 'signin' && (
              <div className="md-field-footer">
                <button
                  type="button"
                  className="login-link-btn"
                  onClick={handleForgotPassword}
                  disabled={signingIn}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {mode === 'register' && (
              <div className="md-field">
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  className="md-input"
                  placeholder=" "
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  disabled={signingIn}
                  required
                />
                <label htmlFor="auth-confirm-password" className="md-label">
                  Confirm Password
                </label>
              </div>
            )}

            <button
              id="btn-email-submit"
              type="submit"
              className="btn btn-primary login-submit-btn"
              disabled={signingIn}
            >
              {signingIn
                ? mode === 'register'
                  ? 'Creating Account…'
                  : 'Signing In…'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Sign In'}
            </button>
          </form>

          <div className="login-divider" aria-hidden="true">
            <span>or</span>
          </div>

          <button
            id="btn-google-signin"
            type="button"
            className="btn-google"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
          >
            <IconGoogle size={18} />
            <span>{signingIn ? 'Please wait…' : 'Continue with Google'}</span>
          </button>

          {(showOpenInBrowser || isEmbedded) && standaloneHref !== '#' && (
            <a
              href={standaloneHref}
              target="_blank"
              rel="noopener noreferrer"
              className="open-browser-link"
            >
              <span>Open in Browser to Sign In</span>
              <IconExternalLink size={14} />
            </a>
          )}

          <p className="login-footnote">
            New accounts get immediate showroom access. Managers can adjust staff roles anytime
            from <strong>Team &amp; Role Access</strong>.
          </p>
        </div>
      </section>
    </main>
  );
}
