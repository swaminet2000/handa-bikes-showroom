import { NextRequest, NextResponse } from 'next/server';
import { resolveOrCreateUserProfile } from '@/lib/firebase-admin';
import { getBikesCollection, getMongoDb, getServiceLogsCollection } from '@/lib/mongodb';
import { buildSeedData } from '@/lib/seed-data';
import type { UserRole } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    let fallbackDisplayName: string | undefined;
    let selectedRole: UserRole | undefined;
    try {
      const body = (await req.json()) as Record<string, unknown>;
      if (typeof body?.displayName === 'string' && body.displayName.trim()) {
        fallbackDisplayName = body.displayName.trim().slice(0, 120);
      }
      if (
        body?.role === 'mechanic' ||
        body?.role === 'editor' ||
        body?.role === 'manager'
      ) {
        selectedRole = body.role;
      }
    } catch {
      // Empty body is valid
    }

    const authRes = await resolveOrCreateUserProfile(req, fallbackDisplayName, selectedRole);
    if (!authRes.ok) return authRes.response;

    const { ctx } = authRes;

    // Seed initial Handa Bikes Showroom inventory once if collection is completely empty
    // ONLY when an authorized Manager signs in.
    let seeded = false;
    if (ctx.profile.role === 'manager') {
      const db = await getMongoDb();
      const bikesCol = getBikesCollection(db);
      const existingCount = await bikesCol.countDocuments({}, { limit: 1 });
      if (existingCount === 0) {
        const { bikes, logs } = buildSeedData(ctx.uid, ctx.displayName);
        if (bikes.length > 0) {
          await bikesCol.insertMany(bikes.map((b) => ({ ...b })));
        }
        if (logs.length > 0) {
          await getServiceLogsCollection(db).insertMany(logs.map((l) => ({ ...l })));
        }
        seeded = true;
      }
    }

    return NextResponse.json({ profile: ctx.profile, seeded });
  } catch (err) {
    console.error('Session bootstrap error:', err);
    return NextResponse.json({ error: 'Failed to initialize staff session.' }, { status: 500 });
  }
}
