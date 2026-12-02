
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    

// src/app.ts
import express from "express";
import cors from "cors";

// src/config/index.ts
import dotenv from "dotenv";
import path from "path";
dotenv.config({
  path: path.join(process.cwd(), ".env")
});
var parseExpiresIn = (value = "") => {
  const text = value.trim();
  if (/^\d+$/.test(text)) return Number(text);
  if (/^\d+\s*(s|m|h|d|w|y|seconds?|minutes?|hours?|days?|weeks?|years?)$/i.test(text)) {
    return text;
  }
  return "7d";
};
var config = {
  port: Number(process.env.PORT),
  connection_string: process.env.DATABASE_URL,
  jwt_secret: process.env.JWT_SECRET,
  jwt_expires_in: parseExpiresIn(process.env.JWT_EXPIRES_IN)
};
var config_default = config;

// src/modules/auth/auth.service.ts
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

// src/db/index.ts
import { Pool } from "pg";

// src/db/schema.ts
var createTable = async () => {
  const userTable = `
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;
  const eventTable = `
  CREATE TABLE IF NOT EXISTS events (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    date TIMESTAMPTZ NOT NULL,
    location VARCHAR(255) NOT NULL,
    total_seats INTEGER NOT NULL CHECK (total_seats > 0),
    available_seats INTEGER NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    organizer_id INTEGER NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CHECK (available_seats >= 0 AND available_seats <= total_seats)
  )
`;
  const bookingTable = `
  CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    attendee_id INTEGER NOT NULL REFERENCES users(id),
    tickets_booked INTEGER NOT NULL CHECK (tickets_booked > 0),
    total_price NUMERIC(12, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
      CHECK (status IN ('confirmed', 'cancelled')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )
`;
  await pool.query(userTable);
  await pool.query(eventTable);
  await pool.query(bookingTable);
  console.log("tables created successfully");
};

// src/db/index.ts
var pool = new Pool({
  connectionString: config_default.connection_string
});
var initDB = async () => {
  try {
    await createTable();
    console.log("Database connection established successfully");
  } catch (error) {
    console.log(error);
  }
};
var db_default = initDB;

// src/modules/auth/auth.repository.ts
var createUser = async (name, email, hashedPassword, role3) => {
  const result = await pool.query(
    `
    INSERT INTO users (name, email, password, role)
    VALUES ($1, $2, $3, COALESCE($4, 'attendee'))
    RETURNING id, name, email, role, created_at, updated_at
    `,
    [name, email, hashedPassword, role3]
  );
  return result.rows[0];
};
var findUserByEmail = async (email) => {
  const result = await pool.query(
    `SELECT id, name, email, password, role FROM users
     WHERE LOWER(email) = LOWER($1)
     ORDER BY (email = $1) DESC
     LIMIT 1`,
    [email]
  );
  return result.rows[0];
};
var authRepository = {
  createUser,
  findUserByEmail
};

// src/utils/AppError.ts
var AppError = class extends Error {
  statusCode;
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
};

// src/modules/auth/auth.service.ts
var createUserIntoDB = async (payload) => {
  const { name, email, password, role: role3 } = payload;
  const existingUser = await authRepository.findUserByEmail(email);
  if (existingUser) {
    throw new AppError(409, "Email already registered");
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  try {
    return await authRepository.createUser(name, email, hashedPassword, role3);
  } catch (error) {
    if (error.code === "23505") {
      throw new AppError(409, "Email already registered");
    }
    throw error;
  }
};
var loginUserIntoDB = async (payload) => {
  const { email, password } = payload;
  const user = await authRepository.findUserByEmail(email);
  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }
  const matchPassword = await bcrypt.compare(password, user.password);
  if (!matchPassword) {
    throw new AppError(401, "Invalid email or password");
  }
  const jwtPayload = {
    id: user.id,
    role: user.role
  };
  const token = jwt.sign(jwtPayload, config_default.jwt_secret, {
    expiresIn: config_default.jwt_expires_in
  });
  const { password: _password, ...safeUser } = user;
  return { token, user: safeUser };
};
var authService = {
  createUserIntoDB,
  loginUserIntoDB
};

// src/modules/auth/auth.controller.ts
var createUser2 = async (req, res) => {
  const result = await authService.createUserIntoDB(req.body);
  res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: result
  });
};
var loginUser = async (req, res) => {
  const result = await authService.loginUserIntoDB(req.body);
  const { id, name, email, role: role3 } = result.user;
  res.status(200).json({
    success: true,
    message: "Login successful",
    data: {
      token: result.token,
      user: {
        id,
        name,
        email,
        role: role3
      }
    }
  });
};
var authController = {
  createUser: createUser2,
  loginUser
};

// src/middleware/validate.middleware.ts
var validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message
    }));
    return res.status(400).json({
      success: false,
      message: "Validation Error",
      errors
    });
  }
  req.body = result.data;
  next();
};

// src/modules/auth/auth.validation.ts
import { z } from "zod";
var signUpSchema = z.object({
  name: z.string({ error: "Name is required" }).trim().min(1, { error: "Name is required" }).max(255, { error: "Name is too long" }),
  email: z.email({ error: "Invalid email address" }).max(255, { error: "Email is too long" }),
  password: z.string({ error: "Password is required" }).min(1, { error: "Password is required" }),
  role: z.enum(["attendee", "organizer"]).optional()
});
var loginSchema = z.object({
  email: z.email({ error: "Invalid email address" }),
  password: z.string({ error: "Password is required" }).min(1, { error: "Password is required" })
});

// src/modules/auth/auth.route.ts
import { Router } from "express";
var router = Router();
router.post("/signup", validate(signUpSchema), authController.createUser);
router.post("/login", validate(loginSchema), authController.loginUser);
var authRoute = router;

// src/middleware/auth.middleware.ts
import jwt2 from "jsonwebtoken";
var auth = (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized"
      });
    }
    const token = header.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized"
      });
    }
    const decoded = jwt2.verify(token, config_default.jwt_secret);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Unauthorized"
    });
  }
};

// src/middleware/role.middleware.ts
var role = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized"
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden"
      });
    }
    next();
  };
};

// src/types/index.ts
var USER_ROLE = {
  attendee: "attendee",
  organizer: "organizer"
};

// src/middleware/error.middleware.ts
var errorMiddleware = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message
    });
  }
  const { type, status, code } = err;
  if (type && status && status >= 400 && status < 500) {
    return res.status(status).json({
      success: false,
      message: "Invalid request body"
    });
  }
  if (code === "22003") {
    return res.status(400).json({
      success: false,
      message: "Value is out of range"
    });
  }
  res.status(500).json({
    success: false,
    message: "Internal server error"
  });
};

// src/modules/event/event.route.ts
import { Router as Router2 } from "express";

// src/modules/event/event.repository.ts
var createEvent = async (payload, organizerId) => {
  const { title, description, category, date, location, total_seats, price } = payload;
  const result = await pool.query(
    `
    INSERT INTO events
      (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
    VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
    RETURNING *
    `,
    [title, description, category, date, location, total_seats, price, organizerId]
  );
  return result.rows[0];
};
var getAllEvents = async (search) => {
  if (search) {
    const result2 = await pool.query(
      `
      SELECT * FROM events
      WHERE title ILIKE $1 OR description ILIKE $1
      ORDER BY created_at DESC
      `,
      [`%${search}%`]
    );
    return result2.rows;
  }
  const result = await pool.query(
    `SELECT * FROM events ORDER BY created_at DESC`
  );
  return result.rows;
};
var getEventWithOrganizer = async (id) => {
  const result = await pool.query(
    `
    SELECT e.*,
      json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS organizer
    FROM events e
    JOIN users u ON u.id = e.organizer_id
    WHERE e.id = $1
    `,
    [id]
  );
  return result.rows[0];
};
var findEventById = async (id) => {
  const result = await pool.query(`SELECT * FROM events WHERE id = $1`, [id]);
  return result.rows[0];
};
var withLockedEvent = async (id, work) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [id]
    );
    const value = await work(result.rows[0], client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
var getSoldTickets = async (eventId, client) => {
  const result = await client.query(
    `
    SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
    FROM bookings
    WHERE event_id = $1 AND status = 'confirmed'
    `,
    [eventId]
  );
  return result.rows[0].sold;
};
var ALLOWED_COLUMNS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "available_seats",
  "price"
];
var updateEvent = async (id, fields, client) => {
  const keys = Object.keys(fields).filter(
    (key) => ALLOWED_COLUMNS.includes(key)
  );
  const setClause = keys.map((key, i) => `${key} = $${i + 1}`).join(", ");
  const values = keys.map((key) => fields[key]);
  const result = await client.query(
    `
    UPDATE events
    SET ${setClause}, updated_at = NOW()
    WHERE id = $${keys.length + 1}
    RETURNING *
    `,
    [...values, id]
  );
  return result.rows[0];
};
var deleteEvent = async (id, client) => {
  await client.query(`DELETE FROM events WHERE id = $1`, [id]);
};
var eventRepository = {
  createEvent,
  getAllEvents,
  getEventWithOrganizer,
  findEventById,
  withLockedEvent,
  getSoldTickets,
  updateEvent,
  deleteEvent
};

// src/modules/event/event.service.ts
var createEventIntoDB = async (payload, organizerId) => {
  return await eventRepository.createEvent(payload, organizerId);
};
var getAllEventsFromDB = async (search) => {
  return await eventRepository.getAllEvents(search?.trim());
};
var getSingleEventFromDB = async (id) => {
  const event = await eventRepository.getEventWithOrganizer(id);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  return event;
};
var updateEventIntoDB = async (id, userId, payload) => {
  return await eventRepository.withLockedEvent(id, async (event, client) => {
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id !== userId) {
      throw new AppError(403, "You are not the owner of this event");
    }
    const fields = { ...payload };
    if (payload.total_seats !== void 0) {
      const sold = await eventRepository.getSoldTickets(id, client);
      const availableSeats = payload.total_seats - sold;
      if (availableSeats < 0) {
        throw new AppError(
          400,
          "total_seats cannot be less than tickets already sold"
        );
      }
      fields.available_seats = availableSeats;
    }
    return await eventRepository.updateEvent(id, fields, client);
  });
};
var deleteEventFromDB = async (id, userId) => {
  await eventRepository.withLockedEvent(id, async (event, client) => {
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id !== userId) {
      throw new AppError(403, "You are not the owner of this event");
    }
    const sold = await eventRepository.getSoldTickets(id, client);
    if (sold > 0) {
      throw new AppError(400, "Cannot delete an event with confirmed bookings");
    }
    await eventRepository.deleteEvent(id, client);
  });
};
var eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventIntoDB,
  deleteEventFromDB
};

// src/utils/parseId.ts
var parseId = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) {
    throw new AppError(400, "Invalid id");
  }
  return id;
};

// src/modules/event/event.controller.ts
var createEvent2 = async (req, res) => {
  const result = await eventService.createEventIntoDB(req.body, req.user.id);
  res.status(201).json({
    success: true,
    message: "Event created successfully",
    data: result
  });
};
var getAllEvents2 = async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search : void 0;
  const result = await eventService.getAllEventsFromDB(search);
  res.status(200).json({
    success: true,
    message: "Events retrieved successfully",
    data: result
  });
};
var getSingleEvent = async (req, res) => {
  const id = parseId(req.params.id);
  const result = await eventService.getSingleEventFromDB(id);
  res.status(200).json({
    success: true,
    message: "Event retrieved successfully",
    data: result
  });
};
var updateEvent2 = async (req, res) => {
  const id = parseId(req.params.id);
  const result = await eventService.updateEventIntoDB(
    id,
    req.user.id,
    req.body
  );
  res.status(200).json({
    success: true,
    message: "Event updated successfully",
    data: result
  });
};
var deleteEvent2 = async (req, res) => {
  const id = parseId(req.params.id);
  await eventService.deleteEventFromDB(id, req.user.id);
  res.status(200).json({
    success: true,
    message: "Event deleted successfully",
    data: null
  });
};
var eventController = {
  createEvent: createEvent2,
  getAllEvents: getAllEvents2,
  getSingleEvent,
  updateEvent: updateEvent2,
  deleteEvent: deleteEvent2
};

// src/modules/event/event.validation.ts
import { z as z2 } from "zod";
var createEventSchema = z2.object({
  title: z2.string({ error: "Title is required" }).trim().min(1, { error: "Title is required" }).max(255, { error: "Title is too long" }),
  description: z2.string({ error: "Description is required" }).trim().min(1, { error: "Description is required" }),
  category: z2.string({ error: "Category is required" }).trim().min(1, { error: "Category is required" }).max(100, { error: "Category is too long" }),
  date: z2.iso.datetime({ offset: true, error: "Invalid date, use ISO format" }),
  location: z2.string({ error: "Location is required" }).trim().min(1, { error: "Location is required" }).max(255, { error: "Location is too long" }),
  total_seats: z2.number({ error: "total_seats must be a number" }).int({ error: "total_seats must be an integer" }).min(1, { error: "Must be at least 1" }).max(2147483647, { error: "total_seats is too large" }),
  price: z2.number({ error: "price must be a number" }).min(0, { error: "Must be 0 or greater" }).max(9999999999e-2, { error: "price is too large" })
});
var updateEventSchema = createEventSchema.partial().refine((data) => Object.keys(data).length > 0, {
  error: "At least one field is required"
});

// src/modules/event/event.route.ts
var router2 = Router2();
router2.get("/", eventController.getAllEvents);
router2.get("/:id", eventController.getSingleEvent);
router2.post(
  "/",
  auth,
  role(USER_ROLE.organizer),
  validate(createEventSchema),
  eventController.createEvent
);
router2.patch(
  "/:id",
  auth,
  role(USER_ROLE.organizer),
  validate(updateEventSchema),
  eventController.updateEvent
);
router2.delete(
  "/:id",
  auth,
  role(USER_ROLE.organizer),
  eventController.deleteEvent
);
var eventRoute = router2;

// src/modules/booking/booking.route.ts
import { Router as Router3 } from "express";

// src/modules/booking/booking.repository.ts
var BOOKING_COLUMNS = `id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at`;
var createBooking = async (eventId, attendeeId, ticketsBooked) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const seatUpdate = await client.query(
      `
      UPDATE events
      SET available_seats = available_seats - $1, updated_at = NOW()
      WHERE id = $2 AND available_seats >= $1
      RETURNING id
      `,
      [ticketsBooked, eventId]
    );
    if (seatUpdate.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    const booking = await client.query(
      `
      INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price)
      SELECT $1::int, $2::int, $3::int, price * $3::int
      FROM events
      WHERE id = $1::int
      RETURNING ${BOOKING_COLUMNS}
      `,
      [eventId, attendeeId, ticketsBooked]
    );
    await client.query("COMMIT");
    return booking.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
var getBookingsByUser = async (userId) => {
  const result = await pool.query(
    `
    SELECT
      b.id,
      json_build_object(
        'id', e.id,
        'title', e.title,
        'date', e.date,
        'location', e.location
      ) AS event,
      b.tickets_booked,
      b.total_price,
      b.status,
      b.created_at
    FROM bookings b
    JOIN events e ON e.id = b.event_id
    WHERE b.attendee_id = $1
    ORDER BY b.created_at DESC
    `,
    [userId]
  );
  return result.rows;
};
var findBookingWithEventDate = async (id) => {
  const result = await pool.query(
    `
    SELECT b.*, e.date AS event_date
    FROM bookings b
    JOIN events e ON e.id = b.event_id
    WHERE b.id = $1
    `,
    [id]
  );
  return result.rows[0];
};
var cancelBooking = async (id) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const cancelled = await client.query(
      `
      UPDATE bookings
      SET status = 'cancelled', updated_at = NOW()
      WHERE id = $1 AND status = 'confirmed'
      RETURNING ${BOOKING_COLUMNS}
      `,
      [id]
    );
    if (cancelled.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    const booking = cancelled.rows[0];
    await client.query(
      `
      UPDATE events
      SET available_seats = available_seats + $1, updated_at = NOW()
      WHERE id = $2
      `,
      [booking.tickets_booked, booking.event_id]
    );
    await client.query("COMMIT");
    return booking;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
var bookingRepository = {
  createBooking,
  getBookingsByUser,
  findBookingWithEventDate,
  cancelBooking
};

// src/modules/booking/booking.service.ts
var createBookingIntoDB = async (payload, userId) => {
  const { event_id, tickets_booked } = payload;
  const event = await eventRepository.findEventById(event_id);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  if (event.organizer_id === userId) {
    throw new AppError(403, "Organizers cannot book their own events");
  }
  if (new Date(event.date).getTime() <= Date.now()) {
    throw new AppError(400, "Event date has already passed");
  }
  if (event.available_seats < tickets_booked) {
    throw new AppError(400, "Insufficient available seats for this event");
  }
  const booking = await bookingRepository.createBooking(
    event_id,
    userId,
    tickets_booked
  );
  if (!booking) {
    throw new AppError(400, "Insufficient available seats for this event");
  }
  return booking;
};
var getMyBookingsFromDB = async (userId) => {
  return await bookingRepository.getBookingsByUser(userId);
};
var cancelBookingIntoDB = async (id, userId) => {
  const booking = await bookingRepository.findBookingWithEventDate(id);
  if (!booking) {
    throw new AppError(404, "Booking not found");
  }
  if (booking.attendee_id !== userId) {
    throw new AppError(403, "You cannot cancel another user's booking");
  }
  if (booking.status === "cancelled") {
    throw new AppError(409, "Booking is already cancelled");
  }
  if (new Date(booking.event_date).getTime() <= Date.now()) {
    throw new AppError(400, "Cannot cancel a booking after the event has started");
  }
  const cancelled = await bookingRepository.cancelBooking(id);
  if (!cancelled) {
    throw new AppError(409, "Booking is already cancelled");
  }
  return cancelled;
};
var bookingService = {
  createBookingIntoDB,
  getMyBookingsFromDB,
  cancelBookingIntoDB
};

// src/modules/booking/booking.controller.ts
var createBooking2 = async (req, res) => {
  const result = await bookingService.createBookingIntoDB(
    req.body,
    req.user.id
  );
  res.status(201).json({
    success: true,
    message: "Tickets booked successfully",
    data: result
  });
};
var getMyBookings = async (req, res) => {
  const result = await bookingService.getMyBookingsFromDB(req.user.id);
  res.status(200).json({
    success: true,
    message: "Bookings retrieved successfully",
    data: result
  });
};
var cancelBooking2 = async (req, res) => {
  const id = parseId(req.params.id);
  const result = await bookingService.cancelBookingIntoDB(id, req.user.id);
  res.status(200).json({
    success: true,
    message: "Booking cancelled successfully",
    data: result
  });
};
var bookingController = {
  createBooking: createBooking2,
  getMyBookings,
  cancelBooking: cancelBooking2
};

// src/modules/booking/booking.validation.ts
import { z as z3 } from "zod";
var createBookingSchema = z3.object({
  event_id: z3.number({ error: "event_id must be a number" }).int({ error: "event_id must be an integer" }).min(1, { error: "Must be at least 1" }).max(2147483647, { error: "Invalid event_id" }),
  tickets_booked: z3.number({ error: "tickets_booked must be a number" }).int({ error: "tickets_booked must be an integer" }).min(1, { error: "Must be at least 1" })
});

// src/modules/booking/booking.route.ts
var router3 = Router3();
router3.post(
  "/",
  auth,
  validate(createBookingSchema),
  bookingController.createBooking
);
router3.get("/", auth, bookingController.getMyBookings);
router3.patch("/:id/cancel", auth, bookingController.cancelBooking);
var bookingRoute = router3;

// src/app.ts
var app = express();
app.use(
  cors({
    origin: "http://localhost:3000",
    optionsSuccessStatus: 200
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/api/v1/auth", authRoute);
app.use("/api/v1/events", eventRoute);
app.use("/api/v1/bookings", bookingRoute);
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to EventHive API",
    author: "Arafat"
  });
});
app.use(errorMiddleware);
var app_default = app;

// src/server.ts
var main = () => {
  app_default.listen(config_default.port, () => {
    console.log(`Server is running on port ${config_default.port}`);
  });
  db_default();
};
main();
//# sourceMappingURL=server.js.map