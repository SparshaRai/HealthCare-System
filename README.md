# Digital Healthcare Records & Appointment System

Backend-only REST API built with Node.js, Express.js, JWT authentication, bcrypt password hashing, and MongoDB/Mongoose.

## Features

- Patient, clinician, and admin registration/login
- JWT authentication and role-based authorization
- Password hashing with bcrypt
- Electronic Medical Records with audit logs
- Appointment booking, modification, cancellation, status lifecycle, and slot conflict detection
- Prescription creation, history, and pharmacy fulfillment stub
- Clinician profiles, availability calendars, patient assignment, and daily schedules
- Admin user management, reports, CSV export, audit logs, and usage metrics
- Centralized validation and error handling

## Tech Stack

- Node.js
- Express.js
- MongoDB with Mongoose
- JWT
- bcryptjs
- express-validator
- Helmet, CORS, rate limiting, compression, Morgan

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create the environment file:

```bash
cp .env.example .env
```

3. Update `.env`:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/digital_healthcare_records
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d
CORS_ORIGIN=http://localhost:3000
```

4. Start MongoDB locally, then seed sample data:

```bash
npm run seed
```

Seeded accounts:

- Admin: `admin@example.com` / `Password123!`
- Clinician: `doctor@example.com` / `Password123!`
- Patient: `patient@example.com` / `Password123!`

5. Run the API:

```bash
npm run dev
```

Production-style start:

```bash
npm start
```

## API Base URL

```text
http://localhost:5000
```

## Authentication

Login returns a JWT. Send it on protected routes:

```http
Authorization: Bearer <token>
```

## Main Endpoints

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`

### Users

- `GET /api/users/me`
- `PATCH /api/users/me`

### EMR

- `GET /api/emr/patient/:patientId`
- `POST /api/emr`
- `PATCH /api/emr/:id`

### Appointments

- `GET /api/appointments`
- `POST /api/appointments`
- `PATCH /api/appointments/:id`
- `PATCH /api/appointments/:id/status`

### Prescriptions

- `GET /api/prescriptions/patient/:patientId`
- `POST /api/prescriptions`
- `PATCH /api/prescriptions/:id/fulfill`

### Clinicians

- `GET /api/clinicians`
- `GET /api/clinicians/me/profile`
- `PATCH /api/clinicians/me/profile`
- `GET /api/clinicians/me/patients`
- `GET /api/clinicians/:clinicianId/schedule?date=2026-05-29`
- `POST /api/clinicians/assign`
- `POST /api/clinicians/unassign`

### Admin

- `GET /api/admin/users`
- `POST /api/admin/clinicians`
- `PATCH /api/admin/users/:id/block`
- `DELETE /api/admin/users/:id`
- `GET /api/admin/reports/appointments`
- `GET /api/admin/reports/appointments.csv`
- `GET /api/admin/audit-logs`
- `GET /api/admin/metrics`

## Postman

Import `postman/DigitalHealthcareRecords.postman_collection.json`.

Recommended flow:

1. Run `POST Auth / Login Admin`.
2. Copy `token` into the collection variable `token`.
3. Run admin, clinician, EMR, prescription, and appointment endpoints.

The collection includes example request bodies and variables for `patientId`, `clinicianId`, `appointmentId`, `recordId`, and `prescriptionId`.

## Notes On Security And Access Control

- Patients can access their own appointments, EMR, and prescriptions.
- Clinicians can access assigned patients and their own schedules.
- Admins can manage users, clinician assignment, reports, audit logs, and system metrics.
- EMR, appointment, prescription, assignment, and admin actions write audit logs.
- Appointment booking checks overlapping scheduled appointments before saving and uses an index for scheduled slot uniqueness.

## Submission Screenshots

Use Postman to test the seeded flow and capture screenshots for:

- Login success showing JWT token
- Patient appointment booking
- Conflict booking returning HTTP `409`
- Clinician creating EMR
- Clinician creating prescription
- Admin reports and audit logs
