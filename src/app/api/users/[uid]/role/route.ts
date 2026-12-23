import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getMongoDb, getUsersCollection } from '@/lib/mongodb';
import { VALID_ROLES } from '@/lib/validation';
import type { UserRole } from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const authRes = await requireStaff(req, ['manager']);
  if (!authRes.ok) return authRes.response;

  const { uid } = await context.params;
  if (!uid) {
    return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const nextRole = String(body.role || '').trim() as UserRole;
  if (!VALID_ROLES.includes(nextRole)) {
    return NextResponse.json(
      { error: 'Invalid role. Must be pending, mechanic, editor, or manager.' },
      { status: 400 }
    );
  }

  try {
    const db = await getMongoDb();
    const usersCol = getUsersCollection(db);
    const current = await usersCol.findOne({ uid }, { projection: { _id: 0 } });
    if (!current) {
      return NextResponse.json({ error: 'Staff member not found.' }, { status: 404 });
    }

    // Prevent locking out the showroom by demoting the last manager
    if (current.role === 'manager' && nextRole !== 'manager') {
      const managerCount = await usersCol.countDocuments({ role: 'manager' });
      if (managerCount <= 1) {
        return NextResponse.json(
          { error: 'At least one Manager must remain active in the showroom.' },
          { status: 400 }
        );
      }
    }

    const updatedAt = new Date().toISOString();
    await usersCol.updateOne({ uid }, { $set: { role: nextRole, updatedAt } });

    return NextResponse.json({
      user: { ...current, role: nextRole, updatedAt },
    });
  } catch (err) {
    console.error('Failed to update user role:', err);
    return NextResponse.json({ error: 'Failed to update staff role.' }, { status: 500 });
  }
}
