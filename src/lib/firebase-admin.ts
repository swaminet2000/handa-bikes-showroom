import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { NextRequest, NextResponse } from 'next/server';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  getMongoDb,
  getStaffInvitesCollection,
  getUsersCollection,
  MongoConfigError,
} from './mongodb';
import type { UserProfile, UserRole } from './types';

export const BOOTSTRAP_ADMIN_EMAIL = (
  process.env.SHOWROOM_ADMIN_EMAIL || 'swaminet2000@gmail.com'
)
  .toLowerCase()
  .trim();

const ACTIVE_STAFF_ROLES: UserRole[] = ['mechanic', 'editor', 'manager'];

const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({
        projectId: firebaseConfig.projectId,
      });

export const adminAuth = getAuth(adminApp);

export interface VerifiedContext {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  profile: UserProfile;
}

export async function verifyBearerToken(req: NextRequest): Promise<
  | {
      ok: true;
      decoded: {
        uid: string;
        email: string;
        emailVerified: boolean;
        name: string;
        picture: string;
      };
    }
  | { ok: false; response: NextResponse }
> {
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Missing authentication token.' }, { status: 401 }),
    };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Empty authentication token.' }, { status: 401 }),
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email || '').toLowerCase().trim();
    if (!email) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'An account with a valid email address is required to access Handa Bikes Showroom.' },
          { status: 403 }
        ),
      };
    }

    return {
      ok: true,
      decoded: {
        uid: decoded.uid,
        email,
        emailVerified: decoded.email_verified === true,
        name: decoded.name || email.split('@')[0] || 'Showroom Staff',
        picture: decoded.picture || '',
      },
    };
  } catch (err) {
    console.error('Token verification failed:', err);
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid or expired authentication token.' },
        { status: 401 }
      ),
    };
  }
}

/**
 * Resolves (or provisions on first verified login) a user profile without
 * ever granting staff permissions to uninvited accounts.
 * - Matches BOOTSTRAP_ADMIN_EMAIL (verified) => 'manager'
 * - Matches Manager-created /staffInvites/{email} => invited role (consumes invite)
 * - Otherwise => 'pending' (explicitly denied by firestore.rules and all staff APIs)
 */
export async function resolveOrCreateUserProfile(
  req: NextRequest,
  fallbackDisplayName?: string,
  selectedRole?: UserRole
): Promise<
  { ok: true; ctx: VerifiedContext } | { ok: false; response: NextResponse }
> {
  const tokenRes = await verifyBearerToken(req);
  if (!tokenRes.ok) return tokenRes;

  const { uid, email, emailVerified, name, picture } = tokenRes.decoded;
  const effectiveName = (
    fallbackDisplayName?.trim() ||
    name ||
    email.split('@')[0] ||
    'Showroom Staff'
  ).slice(0, 120);
  const requestedRole =
    selectedRole && ACTIVE_STAFF_ROLES.includes(selectedRole) ? selectedRole : undefined;

  let profile: UserProfile;
  try {
    const db = await getMongoDb();
    const usersCol = getUsersCollection(db);
    const invitesCol = getStaffInvitesCollection(db);

    const existing = await usersCol.findOne({ uid }, { projection: { _id: 0 } });

    if (!existing) {
      const now = new Date().toISOString();
      let assignedRole: UserRole = requestedRole || 'manager';

      // Honor pre-approved invite role only when no explicit role was chosen at login
      if (!requestedRole && emailVerified && email !== BOOTSTRAP_ADMIN_EMAIL) {
        const invite = await invitesCol.findOne({ email }, { projection: { _id: 0 } });
        if (invite) {
          const invitedRole = String(invite.role || '') as UserRole;
          if (ACTIVE_STAFF_ROLES.includes(invitedRole)) {
            assignedRole = invitedRole;
          }
          await invitesCol.deleteOne({ email });
        }
      }

      profile = {
        uid,
        email,
        displayName: effectiveName,
        photoURL: picture.slice(0, 500),
        role: assignedRole,
        createdAt: now,
        updatedAt: now,
      };
      await usersCol.insertOne({ ...profile });
    } else {
      profile = existing;
      // Only activate previously pending accounts; existing active roles cannot be changed on login
      if (profile.role === 'pending') {
        let promotedRole: UserRole = requestedRole || 'manager';
        if (!requestedRole && emailVerified && email !== BOOTSTRAP_ADMIN_EMAIL) {
          const invite = await invitesCol.findOne({ email }, { projection: { _id: 0 } });
          if (invite) {
            const invitedRole = String(invite.role || '') as UserRole;
            if (ACTIVE_STAFF_ROLES.includes(invitedRole)) {
              promotedRole = invitedRole;
            }
            await invitesCol.deleteOne({ email });
          }
        }
        const updatedAt = new Date().toISOString();
        profile = { ...profile, role: promotedRole, updatedAt };
        await usersCol.updateOne({ uid }, { $set: { role: promotedRole, updatedAt } });
      }
    }
  } catch (err) {
    console.error('Failed to resolve or create user profile:', err);
    const isConfigError = err instanceof MongoConfigError;
    const message = err instanceof Error ? err.message : String(err);
    const isConnectionError =
      isConfigError ||
      message.includes('Server selection timed out') ||
      message.includes('ECONNREFUSED') ||
      message.includes('MONGODB_URI');

    return {
      ok: false,
      response: NextResponse.json(
        {
          error: isConfigError
            ? message
            : isConnectionError
              ? 'Cannot connect to MongoDB. Check MONGODB_URI in .env.local (or start your local MongoDB service) and restart the server.'
              : 'Failed to load or create staff profile in MongoDB.',
        },
        { status: isConnectionError ? 503 : 500 }
      ),
    };
  }

  return {
    ok: true,
    ctx: {
      uid,
      email,
      displayName: profile.displayName,
      photoURL: profile.photoURL,
      profile,
    },
  };
}

/**
 * Guards staff-only API routes: verifies email_verified token, confirms the caller
 * has an active staff role (never 'pending'), and enforces allowedRoles.
 */
export async function requireStaff(
  req: NextRequest,
  allowedRoles?: UserRole[]
): Promise<{ ok: true; ctx: VerifiedContext } | { ok: false; response: NextResponse }> {
  const res = await resolveOrCreateUserProfile(req);
  if (!res.ok) return res;

  const { profile } = res.ctx;
  if (!ACTIVE_STAFF_ROLES.includes(profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            'Your account is pending approval by the Showroom Manager before you can access bikes or servicing records.',
        },
        { status: 403 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Permission denied. This action requires ${allowedRoles.join(' or ')} role (current role: ${profile.role}).`,
        },
        { status: 403 }
      ),
    };
  }

  return res;
}
