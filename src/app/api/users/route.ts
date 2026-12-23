import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getMongoDb, getStaffInvitesCollection, getUsersCollection } from '@/lib/mongodb';

export async function GET(req: NextRequest) {
  const authRes = await requireStaff(req, ['manager']);
  if (!authRes.ok) return authRes.response;

  try {
    const db = await getMongoDb();
    const [users, invites] = await Promise.all([
      getUsersCollection(db).find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray(),
      getStaffInvitesCollection(db)
        .find({}, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .toArray(),
    ]);
    return NextResponse.json({ users, invites });
  } catch (err) {
    console.error('Failed to list users:', err);
    return NextResponse.json({ error: 'Failed to load staff directory.' }, { status: 500 });
  }
}
