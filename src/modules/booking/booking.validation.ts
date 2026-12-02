import { z } from "zod";

export const createBookingSchema = z.object({
  event_id: z
    .number({ error: "event_id must be a number" })
    .int({ error: "event_id must be an integer" })
    .min(1, { error: "Must be at least 1" })
    .max(2147483647, { error: "Invalid event_id" }),
  tickets_booked: z
    .number({ error: "tickets_booked must be a number" })
    .int({ error: "tickets_booked must be an integer" })
    .min(1, { error: "Must be at least 1" }),
});
