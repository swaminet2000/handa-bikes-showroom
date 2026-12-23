import { NextRequest, NextResponse } from 'next/server';
import { resolveOrCreateUserProfile } from '@/lib/firebase-admin';
import { getMongoDb, getUsersCollection } from '@/lib/mongodb';
import { sanitizeStr } from '@/lib/validation';

const MAX_DATA_URL_LEN = 120_000;

function isValidPhotoUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith('data:image/')) {
    return (
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value) &&
      value.length <= MAX_DATA_URL_LEN
    );
  }
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && value.length <= 1000;
  } catch {
    return false;
  }
}

export async function PATCH(req: NextRequest) {
  const authRes = await resolveOrCreateUserProfile(req);
  if (!authRes.ok) return authRes.response;

  const { ctx } = authRes;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const displayName = sanitizeStr(body.displayName, 120);
  if (!displayName) {
    return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
  }

  const rawPhoto = typeof body.photoURL === 'string' ? body.photoURL.trim() : ctx.profile.photoURL;
  if (!isValidPhotoUrl(rawPhoto)) {
    return NextResponse.json(
      { error: 'Please upload a valid image file or provide an http/https photo URL.' },
      { status: 400 }
    );
  }

  try {
    const db = await getMongoDb();
    const usersCol = getUsersCollection(db);
    const updatedAt = new Date().toISOString();

    await usersCol.updateOne(
      { uid: ctx.uid },
      { $set: { displayName, photoURL: rawPhoto, updatedAt } }
    );

    return NextResponse.json({
      user: {
        ...ctx.profile,
        displayName,
        photoURL: rawPhoto,
        updatedAt,
      },
    });
  } catch (err) {
    console.error('Failed to update user profile:', err);
    return NextResponse.json({ error: 'Failed to save profile information.' }, { status: 500 });
  }
}
