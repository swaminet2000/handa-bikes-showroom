import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/firebase-admin';
import { getBikesCollection, getMongoDb, getServiceLogsCollection } from '@/lib/mongodb';

export async function GET(req: NextRequest) {
  const authRes = await requireStaff(req);
  if (!authRes.ok) return authRes.response;

  try {
    const db = await getMongoDb();
    const [logs, bikes] = await Promise.all([
      getServiceLogsCollection(db)
        .find({}, { projection: { _id: 0 } })
        .sort({ createdAt: -1, date: -1 })
        .limit(50)
        .toArray(),
      getBikesCollection(db)
        .find({}, { projection: { _id: 0, id: 1, registrationNumber: 1, model: 1, ownerName: 1 } })
        .toArray(),
    ]);

    const bikeMap = new Map(bikes.map((b) => [b.id, b]));
    const activities = logs.map((log) => {
      const bike = bikeMap.get(log.bikeId);
      return {
        ...log,
        registrationNumber: bike?.registrationNumber || 'Unknown',
        bikeModel: bike?.model || '',
        ownerName: bike?.ownerName || '',
      };
    });

    return NextResponse.json({ activities });
  } catch (err) {
    console.error('Failed to fetch showroom activities:', err);
    return NextResponse.json({ error: 'Failed to load showroom activities.' }, { status: 500 });
  }
}
