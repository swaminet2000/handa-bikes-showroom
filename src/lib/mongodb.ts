import { MongoClient, type Collection, type Db } from 'mongodb';
import type { BikeRecord, ServiceLog, StaffInvite, UserProfile } from './types';

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

export class MongoConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MongoConfigError';
  }
}

export async function getMongoDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new MongoConfigError(
      'MONGODB_URI is not configured. Add MONGODB_URI to .env.local and restart the server.'
    );
  }

  if (!global._mongoClientPromise) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    global._mongoClientPromise = client.connect().catch((err) => {
      global._mongoClientPromise = undefined;
      throw err;
    });
  }

  const client = await global._mongoClientPromise;
  const dbName = process.env.MONGODB_DB?.trim() || undefined;
  return dbName ? client.db(dbName) : client.db();
}

export function getUsersCollection(db: Db): Collection<UserProfile> {
  return db.collection<UserProfile>('users');
}

export function getStaffInvitesCollection(db: Db): Collection<StaffInvite> {
  return db.collection<StaffInvite>('staffInvites');
}

export function getBikesCollection(db: Db): Collection<BikeRecord> {
  return db.collection<BikeRecord>('bikes');
}

export function getServiceLogsCollection(db: Db): Collection<ServiceLog> {
  return db.collection<ServiceLog>('serviceLogs');
}
