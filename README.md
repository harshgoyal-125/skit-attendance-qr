# SKIT Attendance (QR)

QR-based student attendance for SKIT. Students scan a QR, fill a short form, and the admin sees the list and downloads it as CSV.

Live: https://skit-attendance-qr.onrender.com

## How it works

1. Admin opens the private admin link and creates a session (title, date, branch).
2. Each session gets its own 6-character code, QR image and student link: `/s/<CODE>`.
3. Students scan the QR and submit: Name, College ID, Year, Roll Number, Branch, Mobile, College email.
4. The admin page lists every entry per session and downloads a CSV (also "download all" across sessions).

## Rules built in

- All seven fields are mandatory.
- Email must start with `b` and end with `@skit.ac.in` (checked on the client and the server).
- Mobile must be a 10-digit Indian number.
- One attendance entry per student per session: College ID and email are each unique inside a session, so the same student can check in again in a different session but not twice in the same one.
- Sessions can be closed (no new entries) and reopened.
- The admin link is a long random token in the URL; without it every admin route returns 404.

## Stack

- Node.js + Express 4
- MongoDB (Atlas free tier) via the official `mongodb` driver; a JSON file store is used automatically when `MONGODB_URI` is not set (local dev only)
- `qrcode` for server-side QR PNGs
- Plain HTML/CSS/JS front end, no build step

## Environment variables

| Name | Required | Notes |
| --- | --- | --- |
| `MONGODB_URI` | yes in production | Atlas connection string. Without it the app falls back to a local JSON file that does not survive a redeploy. |
| `MONGODB_DB` | no | Database name, defaults to `skit_attendance`. |
| `ADMIN_TOKEN` | yes in production | Secret path segment for the admin link. If unset, a random one is generated at boot and printed in the logs. |
| `PUBLIC_BASE_URL` | no | Base URL encoded into QRs. Defaults to the request's own host, which is what Render serves. |
| `RATE_LIMIT` | no | Max check-ins per IP per 10 minutes, default 25. |

## Run locally

```bash
npm install
ADMIN_TOKEN=devtoken PORT=3000 npm start
# student form: http://localhost:3000/s/<CODE> (create a session from the admin page)
# admin:        http://localhost:3000/admin/devtoken
```

## Data

Two MongoDB collections: `sessions` and `attendance`. Deleting a session from the admin page deletes its attendance rows too.
