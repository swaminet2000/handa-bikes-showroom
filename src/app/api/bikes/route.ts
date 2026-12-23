import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getBikesCollection, getMongoDb, getServiceLogsCollection } from '@/lib/mongodb';
import { validateBikeInput } from '@/lib/validation';
import type { BikeRecord, ServiceLog } from '@/lib/types';

export async function GET(req: NextRequest) {
  const authRes = await requireStaff(req);
  if (!authRes.ok) return authRes.response;

  try {
    const db = await getMongoDb();
    const bikes = await getBikesCollection(db)
      .find({}, { projection: { _id: 0 } })
      .sort({ updatedAt: -1 })
      .toArray();
    return NextResponse.json({ bikes });
  } catch (err) {
    console.error('Failed to fetch bikes:', err);
    return NextResponse.json({ error: 'Failed to fetch bikes.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authRes = await requireStaff(req, ['editor']);
  if (!authRes.ok) return authRes.response;

  const { ctx } = authRes;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = validateBikeInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const data = parsed.data;
  try {
    const db = await getMongoDb();
    const bikesCol = getBikesCollection(db);

    // Enforce unique registration number
    const dup = await bikesCol.findOne(
      { registrationNumber: data.registrationNumber },
      { projection: { _id: 0, id: 1 } }
    );

    if (dup) {
      return NextResponse.json(
        { error: `A bike with registration number ${data.registrationNumber} already exists.` },
        { status: 409 }
      );
    }

    const bikeId = randomUUID();
    const now = new Date().toISOString();

    const bike: BikeRecord = {
      id: bikeId,
      registrationNumber: data.registrationNumber,
      model: data.model,
      brand: data.brand,
      variant: data.variant,
      year: data.year,
      color: data.color,
      engineNumber: data.engineNumber,
      chassisNumber: data.chassisNumber,
      odometerKm: data.odometerKm,
      fuelType: data.fuelType,
      ownerName: data.ownerName,
      ownerPhone: data.ownerPhone,
      ownerEmail: data.ownerEmail,
      ownerAddress: data.ownerAddress,
      purchaseDate: data.purchaseDate,
      warrantyUntil: data.warrantyUntil,
      insuranceUntil: data.insuranceUntil,
      lastServiceDate: data.lastServiceDate,
      nextServiceDueDate: data.nextServiceDueDate,
      nextServiceDueKm: data.nextServiceDueKm,
      servicesNeeded: data.servicesNeeded,
      serviceStatus: data.serviceStatus,
      assignedMechanicName: data.assignedMechanicName,
      assignedMechanicUid: '',
      estimatedCost: data.estimatedCost,
      reminderSent: false,
      lastReminderAt: '',
      reminderNote: '',
      createdByUid: ctx.uid,
      createdAt: now,
      updatedAt: now,
    };

    const purchaseLog: ServiceLog = {
      id: randomUUID(),
      bikeId: bike.id,
      date: bike.purchaseDate,
      type: 'purchase',
      title: `Purchased ${bike.model}${bike.variant ? ` (${bike.variant})` : ''}`,
      description: `Registered for ${bike.ownerName} at Handa Bikes Showroom.${bike.engineNumber ? ` Engine #${bike.engineNumber}.` : ''}${bike.warrantyUntil ? ` Warranty valid until ${bike.warrantyUntil}.` : ''}`,
      servicesPerformed: ['Pre-Delivery Inspection (PDI)', 'Bike Registration'],
      odometerKm: 0,
      cost: 0,
      status: 'done',
      performedBy: ctx.displayName,
      performedByUid: ctx.uid,
      createdAt: now,
    };

    await Promise.all([
      bikesCol.insertOne({ ...bike }),
      getServiceLogsCollection(db).insertOne({ ...purchaseLog }),
    ]);

    return NextResponse.json({ bike, log: purchaseLog }, { status: 201 });
  } catch (err) {
    console.error('Failed to add bike:', err);
    return NextResponse.json({ error: 'Failed to add bike record.' }, { status: 500 });
  }
}
