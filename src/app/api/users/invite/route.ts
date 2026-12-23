import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getMongoDb, getStaffInvitesCollection, getUsersCollection } from '@/lib/mongodb';
import { sanitizeStr } from '@/lib/validation';
import type { ActiveRole, StaffInvite } from '@/lib/types';

const INVITEABLE_ROLES: ActiveRole[] = ['mechanic', 'editor', 'manager'];

export async function POST(req: NextRequest) {
  const authRes = await requireStaff(req, ['manager']);
  if (!authRes.ok) return authRes.response;

  const { ctx } = authRes;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const email = sanitizeStr(body.email, 254).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }

  const role = sanitizeStr(body.role, 20) as ActiveRole;
  if (!INVITEABLE_ROLES.includes(role)) {
    return NextResponse.json(
      { error: 'Invalid role. Must be mechanic, editor, or manager.' },
      { status: 400 }
    );
  }

  try {
    const db = await getMongoDb();
    const usersCol = getUsersCollection(db);
    // If this email already has a signed-in account, update their role directly
    const existingUser = await usersCol.findOne({ email }, { projection: { _id: 0 } });

    const now = new Date().toISOString();
    if (existingUser) {
      await usersCol.updateOne({ email }, { $set: { role, updatedAt: now } });
      const updatedUser = { ...existingUser, role, updatedAt: now };
      return NextResponse.json({ user: updatedUser, activatedExisting: true });
    }

    const invite: StaffInvite = {
      email,
      role,
      invitedByUid: ctx.uid,
      createdAt: now,
    };
    await getStaffInvitesCollection(db).updateOne(
      { email },
      { $set: invite },
      { upsert: true }
    );
    return NextResponse.json({ invite }, { status: 201 });
  } catch (err) {
    console.error('Failed to invite staff:', err);
    return NextResponse.json({ error: 'Failed to create staff invite.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authRes = await requireStaff(req, ['manager']);
  if (!authRes.ok) return authRes.response;

  const email = (req.nextUrl.searchParams.get('email') || '').toLowerCase().trim();
  if (!email) {
    return NextResponse.json({ error: 'Email is required.' }, { status: 400 });
  }

  try {
    const db = await getMongoDb();
    await getStaffInvitesCollection(db).deleteOne({ email });
    return NextResponse.json({ deletedEmail: email });
  } catch (err) {
    console.error('Failed to delete invite:', err);
    return NextResponse.json({ error: 'Failed to remove invite.' }, { status: 500 });
  }
}
