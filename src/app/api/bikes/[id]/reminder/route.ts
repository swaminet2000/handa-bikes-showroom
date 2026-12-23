import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getBikesCollection, getMongoDb, getServiceLogsCollection } from '@/lib/mongodb';
import { sanitizeStr } from '@/lib/validation';
import { todayISO, type BikeRecord, type ServiceLog } from '@/lib/types';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireStaff(req, ['editor', 'manager']);
  if (!authRes.ok) return authRes.response;

  const { ctx } = authRes;
  const { id } = await context.params;

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const note =
    sanitizeStr(body.note, 300) ||
    'Service reminder sent via showroom call/WhatsApp follow-up.';

  try {
    const db = await getMongoDb();
    const bikesCol = getBikesCollection(db);
    const existing = await bikesCol.findOne({ id }, { projection: { _id: 0 } });
    if (!existing) {
      return NextResponse.json({ error: 'Bike not found.' }, { status: 404 });
    }

    const now = new Date().toISOString();

    const updates: Partial<BikeRecord> = {
      reminderSent: true,
      lastReminderAt: now,
      reminderNote: note,
      updatedAt: now,
    };

    const logEntry: ServiceLog = {
      id: randomUUID(),
      bikeId: id,
      date: todayISO(),
      type: 'reminder',
      title: `Service Reminder Sent to ${existing.ownerName}`,
      description: `${note} (Contact: ${existing.ownerPhone})`,
      servicesPerformed: [],
      odometerKm: existing.odometerKm,
      cost: 0,
      status: 'logged',
      performedBy: ctx.displayName,
      performedByUid: ctx.uid,
      createdAt: now,
    };

    await Promise.all([
      bikesCol.updateOne({ id }, { $set: updates }),
      getServiceLogsCollection(db).insertOne({ ...logEntry }),
    ]);

    return NextResponse.json({
      bike: { ...existing, ...updates },
      log: logEntry,
    });
  } catch (err) {
    console.error('Failed to record reminder:', err);
    return NextResponse.json({ error: 'Failed to log service reminder.' }, { status: 500 });
  }
}
