import { pool } from "../../db";

const BOOKING_COLUMNS = `id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at`;

// Seat komano + booking insert, duto ek transaction-e
const createBooking = async (
  eventId: number,
  attendeeId: number,
  ticketsBooked: number,
) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Atomic update: seat thakle-i kombe. Duijon ek shonge last seat nite gele ekjon-i pabe.
    const seatUpdate = await client.query(
      `
      UPDATE events
      SET available_seats = available_seats - $1, updated_at = NOW()
      WHERE id = $2 AND available_seats >= $1
      RETURNING id
      `,
      [ticketsBooked, eventId],
    );

    if (seatUpdate.rowCount === 0) {
      await client.query("ROLLBACK");
      return null; // seat nei
    }

    const booking = await client.query(
      `
      INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price)
      SELECT $1::int, $2::int, $3::int, price * $3::int
      FROM events
      WHERE id = $1::int
      RETURNING ${BOOKING_COLUMNS}
      `,
      [eventId, attendeeId, ticketsBooked],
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

const getBookingsByUser = async (userId: number) => {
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
    [userId],
  );
  return result.rows;
};

// Cancel-er age check-er jonno: booking + event-er date
const findBookingWithEventDate = async (id: number) => {
  const result = await pool.query(
    `
    SELECT b.*, e.date AS event_date
    FROM bookings b
    JOIN events e ON e.id = b.event_id
    WHERE b.id = $1
    `,
    [id],
  );
  return result.rows[0];
};

// Status cancelled + seat ferot, duto ek transaction-e
const cancelBooking = async (id: number) => {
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
      [id],
    );

    if (cancelled.rowCount === 0) {
      await client.query("ROLLBACK");
      return null; // ekoi shomoy onno request age cancel kore felse
    }

    const booking = cancelled.rows[0];

    await client.query(
      `
      UPDATE events
      SET available_seats = available_seats + $1, updated_at = NOW()
      WHERE id = $2
      `,
      [booking.tickets_booked, booking.event_id],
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

export const bookingRepository = {
  createBooking,
  getBookingsByUser,
  findBookingWithEventDate,
  cancelBooking,
};
