import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getBikesCollection, getMongoDb, getServiceLogsCollection } from '@/lib/mongodb';
import { validateBikeInput } from '@/lib/validation';
import type { BikeRecord } from '@/lib/types';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireStaff(req);
  if (!authRes.ok) return authRes.response;

  const { id } = await context.params;
  try {
    const db = await getMongoDb();
    const bike = await getBikesCollection(db).findOne({ id }, { projection: { _id: 0 } });
    if (!bike) {
      return NextResponse.json({ error: 'Bike not found.' }, { status: 404 });
    }
    const logs = await getServiceLogsCollection(db)
      .find({ bikeId: id }, { projection: { _id: 0 } })
      .sort({ date: -1, createdAt: -1 })
      .toArray();

    return NextResponse.json({ bike, logs });
  } catch (err) {
    console.error('Failed to load bike details:', err);
    return NextResponse.json({ error: 'Failed to load bike details.' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireStaff(req, ['editor', 'manager']);
  if (!authRes.ok) return authRes.response;

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const db = await getMongoDb();
    const bikesCol = getBikesCollection(db);
    const existing = await bikesCol.findOne({ id }, { projection: { _id: 0 } });
    if (!existing) {
      return NextResponse.json({ error: 'Bike not found.' }, { status: 404 });
    }

    const merged = { ...existing, ...body };
    const parsed = validateBikeInput(merged);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const updatedData = parsed.data;
    if (updatedData.registrationNumber !== existing.registrationNumber) {
      const dup = await bikesCol.findOne(
        { registrationNumber: updatedData.registrationNumber, id: { $ne: id } },
        { projection: { _id: 0, id: 1 } }
      );
      if (dup) {
        return NextResponse.json(
          { error: `Registration number ${updatedData.registrationNumber} is already in use.` },
          { status: 409 }
        );
      }
    }

    const now = new Date().toISOString();
    const updatedBike: BikeRecord = {
      ...existing,
      ...updatedData,
      updatedAt: now,
    };

    await bikesCol.updateOne({ id }, { $set: updatedBike });
    return NextResponse.json({ bike: updatedBike });
  } catch (err) {
    console.error('Failed to update bike:', err);
    return NextResponse.json({ error: 'Failed to update bike details.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireStaff(req, ['manager']);
  if (!authRes.ok) return authRes.response;

  const { id } = await context.params;
  try {
    const db = await getMongoDb();
    const bikesCol = getBikesCollection(db);
    const existing = await bikesCol.findOne({ id }, { projection: { _id: 0, id: 1 } });
    if (!existing) {
      return NextResponse.json({ error: 'Bike not found.' }, { status: 404 });
    }

    const [, logsDelRes] = await Promise.all([
      bikesCol.deleteOne({ id }),
      getServiceLogsCollection(db).deleteMany({ bikeId: id }),
    ]);

    return NextResponse.json({ deletedId: id, deletedLogs: logsDelRes.deletedCount });
  } catch (err) {
    console.error('Failed to delete bike:', err);
    return NextResponse.json({ error: 'Failed to delete bike record.' }, { status: 500 });
  }
}
