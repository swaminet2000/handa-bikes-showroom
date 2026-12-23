# Handa Bikes Showroom — Servicing Bookings Console (Phase 1)

A Next.js (App Router + TypeScript) web application for **Handa Bikes Showroom** to manage bike servicing bookings, live workshop status, customer reminders, and complete vehicle purchase-to-service histories with role-based access control.

## Roles & Permissions

Authentication uses **Firebase Google Sign-In** with verified server-side ID tokens and role enforcement across every API route:

| Role | Permissions |
| --- | --- |
| **Mechanic** | View bike list & details, update service status (`Pending`, `In Progress`, `Done`), and add service/repair history logs. |
| **Editor** | View & edit bike/owner details, update services needed & key dates, and send/log service reminders for owners. |
| **Manager** | Full access: **Add new bikes**, **Delete bikes**, manage staff roles & pre-approved email invites, and preview Mechanic/Editor views. |

Uninvited signed-in accounts are held in **Pending Approval** with zero access to customer or bike records until approved by a Manager.

## Getting Started Locally

### Prerequisites
- Node.js 22+ (or Bun)
- Google Cloud CLI (`gcloud`) signed in to the connected project (`empyrean-eye-b3zd3`), or a `GOOGLE_APPLICATION_CREDENTIALS` service account JSON for backend Firebase Admin SDK access when running outside Google Cloud.

### 1. Install Dependencies
```bash
npm install
# or
bun install
```

### 2. Run the Development Server
```bash
npm run dev
```
Open `http://localhost:8080` in your browser (note: use `localhost`, not `127.0.0.1`, for Firebase Google Sign-In).

### 3. Production Build & Start
```bash
npm run build
npm start
```

## Key Configuration Files
- `firebase-applet-config.json` — Firebase Web App client configuration and named Firestore Enterprise database ID (`handa-bikes-db`).
- `firebase-blueprint.json` — Data schema for `users`, `staffInvites`, `bikes`, and `serviceLogs`.
- `firestore.rules` — Least-privilege Firestore security rules (all mutations restricted to verified backend API routes).
- `server.js` — Node.js HTTP entrypoint serving Next.js on `PORT` (defaults to `8080`).

## Environment Variables (Optional)
- `SHOWROOM_ADMIN_EMAIL` — Defaults to `swaminet2000@gmail.com`. Keep synchronized with `firestore.rules` (`isAdmin()`) if changed.
- `PORT` — HTTP server port (default `8080`).

## API Endpoints
- `POST /api/auth/session` — Verifies Firebase ID token, resolves/provisions profile, and seeds initial demo fleet on first Manager sign-in.
- `GET /api/bikes` — List all bikes (active staff only).
- `POST /api/bikes` — Add a new bike + purchase history log (**Manager only**).
- `GET /api/bikes/[id]` — Fetch bike details and chronological history logs (active staff only).
- `PATCH /api/bikes/[id]` — Update bike/owner details, dates, and services needed (**Editor / Manager**).
- `DELETE /api/bikes/[id]` — Delete bike and its history logs (**Manager only**).
- `PATCH /api/bikes/[id]/status` — Update service status and auto-log history (**Mechanic / Manager**).
- `POST /api/bikes/[id]/reminder` — Log owner service reminder follow-up (**Editor / Manager**).
- `POST /api/bikes/[id]/history` — Add a service/repair/inspection history entry (active staff).
- `GET /api/users` — List registered staff and pre-approved invites (**Manager only**).
- `POST /api/users/invite` / `DELETE /api/users/invite?email=...` — Manage pre-approved staff invites (**Manager only**).
- `PATCH /api/users/[uid]/role` — Assign or revoke a staff member's role (**Manager only**).
