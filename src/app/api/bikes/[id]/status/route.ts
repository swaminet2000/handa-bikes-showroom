import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getBikesCollection, getMongoDb, getServiceLogsCollection } from '@/lib/mongodb';
import { sanitizeNumber, sanitizeStr, VALID_STATUSES } from '@/lib/validation';
import { STATUS_META, todayISO, type BikeRecord, type ServiceLog, type ServiceStatus } from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireStaff(req, ['mechanic', 'manager']);
  if (!authRes.ok) return authRes.response;

  const { ctx } = authRes;
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const nextStatus = sanitizeStr(body.serviceStatus, 20) as ServiceStatus;
  if (!VALID_STATUSES.includes(nextStatus)) {
    return NextResponse.json(
      { error: 'Invalid status. Must be pending, in_progress, or done.' },
      { status: 400 }
    );
  }

  try {
    const db = await getMongoDb();
    const bikesCol = getBikesCollection(db);
    const existing = await bikesCol.findOne({ id }, { projection: { _id: 0 } });
    if (!existing) {
      return NextResponse.json({ error: 'Bike not found.' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const note = sanitizeStr(body.note, 500);
    const odometerKm =
      body.odometerKm !== undefined
        ? sanitizeNumber(body.odometerKm, existing.odometerKm, 0, 500_000)
        : existing.odometerKm;
    const assignedMechanicName =
      sanitizeStr(body.assignedMechanicName, 120) ||
      existing.assignedMechanicName ||
      ctx.displayName;

    const updates: Partial<BikeRecord> = {
      serviceStatus: nextStatus,
      odometerKm,
      assignedMechanicName,
      assignedMechanicUid: ctx.uid,
      updatedAt: now,
    };

    if (nextStatus === 'done') {
      updates.lastServiceDate = todayISO();
      // Reset next due date 4 months out if it was overdue or due soon
      const d = new Date();
      d.setDate(d.getDate() + 120);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      updates.nextServiceDueDate = `${y}-${m}-${day}`;
      updates.nextServiceDueKm = odometerKm + 4000;
      updates.reminderSent = false;
    }

    const logEntry: ServiceLog = {
      id: randomUUID(),
      bikeId: id,
      date: todayISO(),
      type: nextStatus === 'done' ? 'service' : 'status_change',
      title: `Status changed to ${STATUS_META[nextStatus].label}`,
      description:
        note ||
        `Updated from ${STATUS_META[existing.serviceStatus].label} to ${STATUS_META[nextStatus].label} by ${ctx.displayName}.`,
      servicesPerformed: nextStatus === 'done' ? existing.servicesNeeded : [],
      odometerKm,
      cost: nextStatus === 'done' ? existing.estimatedCost : 0,
      status: nextStatus,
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
    console.error('Failed to update service status:', err);
    return NextResponse.json({ error: 'Failed to update service status.' }, { status: 500 });
  }
}
