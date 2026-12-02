# EventHive API

A modular, production-style REST backend for **event management and ticket booking**. Organizers publish events with a fixed seat inventory, attendees browse and book tickets, and the API keeps seat counts consistent through transactional, race-safe updates.

Built with **Node.js, Express 5, TypeScript (strict), PostgreSQL (native `pg`, no ORM), JWT, bcrypt and Zod**.

| | |
|---|---|
| **Live API** | https://event-hive-flax-two.vercel.app |
| **GitHub** | https://github.com/ziaulhoquearafat/EventHive-Server |
| **Interview video** | `https://your-video-link` *(replace after upload)* |
| **Base URL** | `/api/v1` |

---

## Table of Contents

1. [Features](#features)
2. [Tech Stack](#tech-stack)
3. [Architecture](#architecture)
4. [Project Structure](#project-structure)
5. [Database Design](#database-design)
6. [Getting Started](#getting-started)
7. [Environment Variables](#environment-variables)
8. [Authentication & Authorization](#authentication--authorization)
9. [API Reference](#api-reference)
10. [Response & Error Format](#response--error-format)
11. [Business Rules](#business-rules)
12. [Security Notes](#security-notes)
13. [Deployment](#deployment)
14. [Interview Video](#interview-video)

---

## Features

- **JWT authentication** with bcrypt password hashing
- **Role-based access control**: `attendee` and `organizer`
- **Event management**: create, list, search, view, update and delete (owner-only for write operations)
- **Case-insensitive search** on event title and description (`ILIKE`)
- **Ticket booking** with automatic price calculation and seat validation
- **Seat inventory integrity**: booking and cancellation run inside database transactions
- **Race-condition safe**: the last seat cannot be sold twice
- **Smart seat adjustment** when an organizer changes `total_seats`
- **Centralized error handling** through a custom `AppError` class
- **Request validation** with Zod, returning field-level error messages
- **Database-level constraints** (`CHECK`, `UNIQUE`, `NOT NULL`, foreign keys, cascade delete)

## Tech Stack

| Technology | Purpose |
|---|---|
| Node.js | Runtime |
| TypeScript (`strict: true`) | Type safety |
| Express 5 | HTTP framework (async errors are forwarded automatically) |
| PostgreSQL + `pg` (`Pool`) | Database, raw parameterized SQL, no ORM |
| `jsonwebtoken` | Token signing and verification |
| `bcrypt` | Password hashing (10 salt rounds) |
| Zod | Request body validation |
| `tsx` | TypeScript execution and dev watch mode |

## Architecture

The project follows a **feature-based (modular) layered architecture**. Every module owns its route, controller, service, repository and validation files.

```
Request
  → Route          (path, method, middleware chain)
  → Middleware     (auth → role → validate)
  → Controller     (reads the request, sends the response)
  → Service        (business rules, throws AppError)
  → Repository     (the ONLY layer that runs SQL)
  → PostgreSQL
```

| Layer | Responsibility |
|---|---|
| **Route** | Declares endpoints and wires middleware |
| **Controller** | Thin HTTP layer: extracts input, calls the service, formats the response |
| **Service** | Business logic such as ownership checks, seat math and status rules |
| **Repository** | Parameterized SQL and transactions only |
| **Validation** | Zod schemas for request bodies |

Errors thrown anywhere (`throw new AppError(404, "...")`) bubble up to a single error-handling middleware, so controllers contain no `try/catch` boilerplate.

## Project Structure

```
EventHive/
├── README.md
├── .env.example
├── package.json
├── tsconfig.json
└── src/
    ├── app.ts                       # Express app, route mounting, error middleware
    ├── server.ts                    # Server bootstrap + DB initialisation
    ├── config/
    │   └── index.ts                 # Environment configuration
    ├── db/
    │   ├── index.ts                 # pg Pool + initDB
    │   └── schema.ts                # CREATE TABLE statements (runs at startup)
    ├── middleware/
    │   ├── auth.middleware.ts       # JWT verification → 401
    │   ├── role.middleware.ts       # Role check → 403
    │   ├── validate.middleware.ts   # Zod validation → 400
    │   ├── error.middleware.ts      # Centralized error handler
    │   └── index.d.ts               # Express Request.user typing
    ├── types/
    │   └── index.ts                 # Role type and USER_ROLE constants
    ├── utils/
    │   ├── AppError.ts              # Custom error with HTTP status code
    │   └── parseId.ts               # Safe :id parsing → 400
    └── modules/
        ├── auth/       (route, controller, service, repository, validation, interface)
        ├── event/      (route, controller, service, repository, validation, interface)
        └── booking/    (route, controller, service, repository, validation, interface)
```

## Database Design

Three tables are created automatically on server start (`CREATE TABLE IF NOT EXISTS`), in dependency order: `users` → `events` → `bookings`.

```
users ──< events (organizer_id)
users ──< bookings (attendee_id)
events ──< bookings (event_id, ON DELETE CASCADE)
```

### `users`

| Column | Type | Constraints |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `name` | `VARCHAR(255)` | `NOT NULL` |
| `email` | `VARCHAR(255)` | `UNIQUE NOT NULL` |
| `password` | `VARCHAR(255)` | `NOT NULL` (bcrypt hash, never returned) |
| `role` | `VARCHAR(50)` | `NOT NULL DEFAULT 'attendee'`, `CHECK (role IN ('attendee','organizer'))` |
| `created_at`, `updated_at` | `TIMESTAMP` | Default `CURRENT_TIMESTAMP` |

### `events`

| Column | Type | Constraints |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `title` | `VARCHAR(255)` | `NOT NULL` |
| `description` | `TEXT` | `NOT NULL` |
| `category` | `VARCHAR(100)` | `NOT NULL` |
| `date` | `TIMESTAMPTZ` | `NOT NULL` |
| `location` | `VARCHAR(255)` | `NOT NULL` |
| `total_seats` | `INTEGER` | `NOT NULL CHECK (total_seats > 0)` |
| `available_seats` | `INTEGER` | `NOT NULL`, `CHECK (available_seats >= 0 AND available_seats <= total_seats)` |
| `price` | `NUMERIC(10,2)` | `NOT NULL CHECK (price >= 0)` |
| `organizer_id` | `INTEGER` | `NOT NULL`, foreign key to `users(id)` |
| `created_at`, `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` |

### `bookings`

| Column | Type | Constraints |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `event_id` | `INTEGER` | `NOT NULL`, foreign key to `events(id)` **`ON DELETE CASCADE`** |
| `attendee_id` | `INTEGER` | `NOT NULL`, foreign key to `users(id)` |
| `tickets_booked` | `INTEGER` | `NOT NULL CHECK (tickets_booked > 0)` |
| `total_price` | `NUMERIC(12,2)` | `NOT NULL` (`tickets_booked × event.price`) |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'confirmed'`, `CHECK (status IN ('confirmed','cancelled'))` |
| `created_at`, `updated_at` | `TIMESTAMPTZ` | Default `CURRENT_TIMESTAMP` |

> **Setup note:** there is no manual migration step. The table definitions live in `src/db/schema.ts` and run automatically when the server starts, so an empty PostgreSQL database is all you need.

## Getting Started

### Prerequisites

- Node.js LTS (22.x or 24.x)
- A PostgreSQL database (local, [Neon](https://neon.tech), Supabase or Aiven)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/ziaulhoquearafat/EventHive-Server.git
cd EventHive-Server

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# then edit .env with your DATABASE_URL and JWT_SECRET

# 4. Start the development server (auto-reload)
npm run dev

# 5. Production build and run (bundles src/server.ts into dist/ with tsup)
npm run build
npm start
```

On startup the server connects to PostgreSQL and creates the tables if they do not exist. The API is then available at `http://localhost:<PORT>/api/v1`.

## Environment Variables

Copy `.env.example` to `.env`:

| Variable | Required | Description | Example |
|---|---|---|---|
| `PORT` | Yes | Port the server listens on | `5000` |
| `DATABASE_URL` | Yes | PostgreSQL connection string | `postgresql://user:pass@host/db?sslmode=require` |
| `JWT_SECRET` | Yes | Secret for signing JWTs (use a long random string) | `openssl rand -hex 32` |
| `JWT_EXPIRES_IN` | No | Token lifetime, such as `7d`, `12h` or a number of seconds (defaults to 7 days) | `7d` |

Generate a strong secret:

```bash
openssl rand -hex 32
```

## Authentication & Authorization

1. Register with `POST /api/v1/auth/signup`, then log in with `POST /api/v1/auth/login` to receive a JWT.
2. Send the token in the `Authorization` header on every protected endpoint:

```
Authorization: Bearer <JWT_TOKEN>
```

The `Bearer ` prefix is optional: `Authorization: <JWT_TOKEN>` works too.

3. The JWT payload is `{ "id": <user id>, "role": "<role>" }`.

| Situation | Status |
|---|---|
| Missing, malformed, invalid or expired token | `401 Unauthorized` |
| Valid token but insufficient role | `403 Forbidden` |
| Valid token, but acting on a resource owned by someone else | `403 Forbidden` |

### Roles

| Role | Permissions |
|---|---|
| **attendee** | Register, log in, browse and search events, book tickets, view own bookings, cancel own bookings |
| **organizer** | Everything an attendee can do **except booking tickets for their own events (403)**, plus create, update and delete their own events |

`role` is optional at signup and defaults to `attendee`. Only `attendee` and `organizer` are accepted.

## API Reference

**Base URL:** `/api/v1`

| # | Method | Endpoint | Access |
|---|---|---|---|
| 1 | `POST` | `/auth/signup` | Public |
| 2 | `POST` | `/auth/login` | Public |
| 3 | `POST` | `/events` | Organizer |
| 4 | `GET` | `/events` (optional `?search=`) | Public |
| 5 | `GET` | `/events/:id` | Public |
| 6 | `PATCH` | `/events/:id` | Organizer (owner only) |
| 7 | `DELETE` | `/events/:id` | Organizer (owner only) |
| 8 | `POST` | `/bookings` | Authenticated |
| 9 | `GET` | `/bookings` | Authenticated |
| 10 | `PATCH` | `/bookings/:id/cancel` | Authenticated (booking owner) |

---

### 1. Register

`POST /api/v1/auth/signup` · Public

**Request body**

```json
{
  "name": "Sarah Connor",
  "email": "sarah@eventhive.com",
  "password": "securePassword123",
  "role": "organizer"
}
```

`role` is optional (defaults to `attendee`).

**Response `201 Created`**

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Sarah Connor",
    "email": "sarah@eventhive.com",
    "role": "organizer",
    "created_at": "2026-11-15T09:00:00.000Z",
    "updated_at": "2026-11-15T09:00:00.000Z"
  }
}
```

**Errors:** `400` validation failure · `409` email already registered

---

### 2. Login

`POST /api/v1/auth/login` · Public

**Request body**

```json
{
  "email": "sarah@eventhive.com",
  "password": "securePassword123"
}
```

**Response `200 OK`**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com",
      "role": "organizer"
    }
  }
}
```

**Errors:** `400` validation failure · `401` invalid email or password (same message for both cases)

---

### 3. Create Event

`POST /api/v1/events` · Organizer only

**Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)

**Request body**

```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```

`organizer_id` is taken from the token, never from the body. `available_seats` is initialised to `total_seats`.

**Response `201 Created`**

```json
{
  "success": true,
  "message": "Event created successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T10:30:00.000Z"
  }
}
```

**Errors:** `400` validation failure · `401` missing/invalid token · `403` caller is not an organizer

---

### 4. Get All Events

`GET /api/v1/events` or `GET /api/v1/events?search=TypeScript` · Public

`search` performs a case-insensitive partial match on `title` or `description`. Results are ordered by `created_at` descending (newest first). An empty result returns `200` with `"data": []`.

**Response `200 OK`**

```json
{
  "success": true,
  "message": "Events retrieved successfully",
  "data": [
    {
      "id": 1,
      "title": "TypeScript Advanced Architecture",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T10:30:00.000Z"
    }
  ]
}
```

---

### 5. Get Single Event

`GET /api/v1/events/:id` · Public

**Response `200 OK`**

```json
{
  "success": true,
  "message": "Event retrieved successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T10:30:00.000Z",
    "organizer": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com"
    }
  }
}
```

**Errors:** `400` invalid id · `404` event not found

---

### 6. Update Event

`PATCH /api/v1/events/:id` · Organizer who created the event

**Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)

Updatable fields: `title`, `description`, `category`, `date`, `location`, `total_seats`, `price` (at least one required). Only the fields you send are changed.

**Request body**

```json
{
  "title": "TypeScript Masterclass",
  "total_seats": 60
}
```

**Seat adjustment rule:** when `total_seats` changes, `available_seats = new_total_seats − tickets_sold` (sold = sum of `tickets_booked` of *confirmed* bookings). Example: 50 seats with 10 sold, updated to 60 → `available_seats = 50`. If the result would be negative the request is rejected with `400`. Changing `price` affects future bookings only.

**Response `200 OK`**

```json
{
  "success": true,
  "message": "Event updated successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Masterclass",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 60,
    "available_seats": 60,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T11:00:00.000Z"
  }
}
```

**Errors:** `400` validation failure / empty body / `total_seats` below tickets sold · `401` · `403` not the owner · `404` event not found

---

### 7. Delete Event

`DELETE /api/v1/events/:id` · Organizer who created the event

**Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)

An event with any **confirmed** booking cannot be deleted. Remaining cancelled bookings are removed with it (cascade delete).

**Response `200 OK`**

```json
{
  "success": true,
  "message": "Event deleted successfully",
  "data": null
}
```

**Errors:** `400` event has confirmed bookings · `401` · `403` not the owner · `404` event not found

---

### 8. Book Tickets

`POST /api/v1/bookings` · Authenticated (attendee or organizer)

**Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)

**Request body**

```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```

**Rules, checked in this order:**

1. Event not found → `404`
2. Event belongs to the caller → `403` (organizers cannot book their own events)
3. Event date already passed → `400`
4. `available_seats < tickets_booked` → `400`
5. `total_price = event.price × tickets_booked`; seats are decremented and the booking is inserted as `confirmed`

**Response `201 Created`**

```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "confirmed",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T11:15:00.000Z"
  }
}
```

**Errors:** `400` validation failure / insufficient seats / event already passed · `401` · `403` organizer booking own event · `404` event not found

---

### 9. Get My Bookings

`GET /api/v1/bookings` · Authenticated

Returns only the caller's bookings, newest first. An empty list returns `200` with `"data": []`.

**Response `200 OK`**

```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 1,
      "event": {
        "id": 1,
        "title": "TypeScript Masterclass",
        "date": "2026-12-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub"
      },
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-11-15T11:15:00.000Z"
    }
  ]
}
```

**Errors:** `401` missing/invalid token

---

### 10. Cancel Booking

`PATCH /api/v1/bookings/:id/cancel` · Authenticated (booking owner)

**Headers:** `Authorization: Bearer <JWT_TOKEN>` (or `Authorization: <JWT_TOKEN>`)

**Rules, checked in this order:**

1. Booking not found → `404`
2. Booking belongs to another user → `403`
3. Already cancelled → `409`
4. Event date already passed → `400`
5. Status becomes `cancelled` and `tickets_booked` is added back to `available_seats`

**Response `200 OK`**

```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "cancelled",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T12:00:00.000Z"
  }
}
```

**Errors:** `400` invalid id / event already passed · `401` · `403` booking belongs to another user · `404` booking not found · `409` already cancelled

## Response & Error Format

**Success**

```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

**Validation error (`400`)**

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [{ "field": "tickets_booked", "message": "Must be at least 1" }]
}
```

**Business-rule error**

```json
{
  "success": false,
  "message": "Insufficient available seats for this event"
}
```

### Status codes

| Code | Meaning |
|---|---|
| `200` | Successful GET, PATCH, DELETE |
| `201` | Resource created |
| `400` | Validation failure, invalid id, insufficient seats, event already passed, `total_seats` below tickets sold, deletion blocked by confirmed bookings |
| `401` | Missing, invalid or expired token |
| `403` | Insufficient role, organizer booking own event, or accessing another user's resource |
| `404` | Event or booking not found |
| `409` | Duplicate email, or booking already cancelled |
| `500` | Unexpected server or database failure (generic message, no internals exposed) |

## Business Rules

### Seat inventory

`available_seats` always satisfies `0 ≤ available_seats ≤ total_seats`. This is enforced both in application code and by a database `CHECK` constraint.

### Transactions

Booking and cancellation each change two tables, so both run inside a transaction on a dedicated pooled client (`BEGIN` → `COMMIT`, `ROLLBACK` on error, client always released in `finally`).

- **Book:** decrement `events.available_seats` and insert the booking together.
- **Cancel:** mark the booking `cancelled` and return the seats together.
- **Update / delete event:** lock the event row (`SELECT ... FOR UPDATE`) before counting sold tickets, so a booking cannot slip in between the check and the write.

### Race-condition safety

Seats are reserved with a single conditional statement:

```sql
UPDATE events
SET available_seats = available_seats - $1
WHERE id = $2 AND available_seats >= $1
```

If two users try to take the last seat at the same moment, the database lets only one `UPDATE` succeed. The other affects 0 rows and receives `400`. Cancellation uses the same idea (`WHERE status = 'confirmed'`), so a booking can never be cancelled, and refunded, twice.

### Price handling

`total_price` is computed in SQL from the event's current price at booking time. Later price changes never alter existing bookings.

## Security Notes

- **SQL injection:** every query is parameterized (`$1, $2, ...`). The only dynamic SQL is the `SET` clause of the event update, and its column names come from a fixed whitelist, never from user input; all values stay parameterized.
- **Passwords:** hashed with bcrypt (10 salt rounds); the hash is never returned. `RETURNING` clauses list columns explicitly.
- **Mass-assignment:** Zod strips unknown fields, so clients cannot set `organizer_id` or `available_seats` directly.
- **Error hygiene:** unexpected errors return a generic `500` message with no stack trace or raw SQL error.
- **Login:** invalid email and invalid password return the same `401` message to avoid revealing which accounts exist.
- **Secrets:** `.env` is git-ignored; configuration is read from environment variables only.

## Deployment

Deployed on **Vercel** (API) with **Neon** (PostgreSQL).

The TypeScript source is bundled into `dist/server.js` with **tsup** (`npm run build`), and `vercel.json` routes every request to that file through `@vercel/node`.

1. Create a Neon project and copy its connection string (the pooled connection string is recommended for serverless).
2. Build the project and make sure `dist/server.js` exists:
   ```bash
   npm run build
   ```
3. Install the Vercel CLI, log in and deploy:
   ```bash
   npm i -g vercel
   vercel login
   vercel --prod
   ```
4. Add the environment variables `PORT`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN` under *Project Settings → Environment Variables*, then redeploy so they take effect.
5. Tables are created automatically on startup (`CREATE TABLE IF NOT EXISTS`).

Verify the deployment:

```bash
curl https://event-hive-flax-two.vercel.app/
# {"success":true,"message":"Welcome to EventHive API", ...}
```

## Interview Video

Walkthrough of the selected technical questions:

**Video link:** `https://video-link`

---

Built as an assignment project by **Ziaul Hoque Arafat**.
