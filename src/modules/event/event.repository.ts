import type { PoolClient } from "pg";
import { pool } from "../../db";
import type { ICreateEvent } from "./event.interface";

const createEvent = async (payload: ICreateEvent, organizerId: number) => {
  const { title, description, category, date, location, total_seats, price } =
    payload;

  const result = await pool.query(
    `
    INSERT INTO events
      (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
    VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
    RETURNING *
    `,
    [title, description, category, date, location, total_seats, price, organizerId],
  );
  return result.rows[0];
};

const getAllEvents = async (search?: string) => {
  if (search) {
    const result = await pool.query(
      `
      SELECT * FROM events
      WHERE title ILIKE $1 OR description ILIKE $1
      ORDER BY created_at DESC
      `,
      [`%${search}%`],
    );
    return result.rows;
  }

  const result = await pool.query(
    `SELECT * FROM events ORDER BY created_at DESC`,
  );
  return result.rows;
};

const getEventWithOrganizer = async (id: number) => {
  const result = await pool.query(
    `
    SELECT e.*,
      json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS organizer
    FROM events e
    JOIN users u ON u.id = e.organizer_id
    WHERE e.id = $1
    `,
    [id],
  );
  return result.rows[0];
};

const findEventById = async (id: number) => {
  const result = await pool.query(`SELECT * FROM events WHERE id = $1`, [id]);
  return result.rows[0];
};

// Event row lock kore transaction-er bhitore kaj chalay.
// Lock thaka obosthay oi event-e notun booking dhukte pare na.
const withLockedEvent = async <T>(
  id: number,
  work: (event: any, client: PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [id],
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

const getSoldTickets = async (
  eventId: number,
  client: PoolClient,
): Promise<number> => {
  const result = await client.query(
    `
    SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
    FROM bookings
    WHERE event_id = $1 AND status = 'confirmed'
    `,
    [eventId],
  );
  return result.rows[0].sold;
};

const ALLOWED_COLUMNS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "available_seats",
  "price",
];

const updateEvent = async (
  id: number,
  fields: Record<string, unknown>,
  client: PoolClient,
) => {
  // column name shudhu whitelist theke ashe, user input na. Value gulo $1, $2 diye parameterized.
  const keys = Object.keys(fields).filter((key) =>
    ALLOWED_COLUMNS.includes(key),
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
    [...values, id],
  );
  return result.rows[0];
};

const deleteEvent = async (id: number, client: PoolClient) => {
  await client.query(`DELETE FROM events WHERE id = $1`, [id]);
};

export const eventRepository = {
  createEvent,
  getAllEvents,
  getEventWithOrganizer,
  findEventById,
  withLockedEvent,
  getSoldTickets,
  updateEvent,
  deleteEvent,
};
