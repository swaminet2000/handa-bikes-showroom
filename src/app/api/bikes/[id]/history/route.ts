import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getBikesCollection, getMongoDb, getServiceLogsCollection } from '@/lib/mongodb';
import {
  sanitizeNumber,
  sanitizeServices,
  sanitizeStr,
  VALID_LOG_STATUSES,
  VALID_LOG_TYPES,
} from '@/lib/validation';
import { todayISO, type LogStatus, type LogType, type ServiceLog } from '@/lib/types';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireStaff(req, ['mechanic', 'editor', 'manager']);
  if (!authRes.ok) return authRes.response;

  const { ctx } = authRes;
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const title = sanitizeStr(body.title, 160);
  const description = sanitizeStr(body.description, 1000);
  if (!title || !description) {
    return NextResponse.json(
      { error: 'Title and description are required for a history entry.' },
      { status: 400 }
    );
  }

  const rawType = sanitizeStr(body.type, 30) as LogType;
  const type: LogType = VALID_LOG_TYPES.includes(rawType) ? rawType : 'service';

  const rawStatus = sanitizeStr(body.status, 30) as LogStatus;
  const status: LogStatus = VALID_LOG_STATUSES.includes(rawStatus) ? rawStatus : 'done';

  try {
    const db = await getMongoDb();
    const bikesCol = getBikesCollection(db);
    const existing = await bikesCol.findOne({ id }, { projection: { _id: 0 } });
    if (!existing) {
      return NextResponse.json({ error: 'Bike not found.' }, { status: 404 });
    }
    const now = new Date().toISOString();

    const logEntry: ServiceLog = {
      id: randomUUID(),
      bikeId: id,
      date: sanitizeStr(body.date, 20) || todayISO(),
      type,
      title,
      description,
      servicesPerformed: sanitizeServices(body.servicesPerformed),
      odometerKm: sanitizeNumber(body.odometerKm, existing.odometerKm, 0, 500_000),
      cost: sanitizeNumber(body.cost, 0, 0, 500_000),
      status,
      performedBy: ctx.displayName,
      performedByUid: ctx.uid,
      createdAt: now,
    };

    const ops: Promise<unknown>[] = [getServiceLogsCollection(db).insertOne({ ...logEntry })];
    if (logEntry.odometerKm > existing.odometerKm) {
      ops.push(
        bikesCol.updateOne({ id }, { $set: { odometerKm: logEntry.odometerKm, updatedAt: now } })
      );
    }
    await Promise.all(ops);

    return NextResponse.json({ log: logEntry }, { status: 201 });
  } catch (err) {
    console.error('Failed to add history log:', err);
    return NextResponse.json({ error: 'Failed to add history entry.' }, { status: 500 });
  }
}
