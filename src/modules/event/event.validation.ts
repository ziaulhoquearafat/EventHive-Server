import { z } from "zod";

export const createEventSchema = z.object({
  title: z
    .string({ error: "Title is required" })
    .trim()
    .min(1, { error: "Title is required" }),
  description: z
    .string({ error: "Description is required" })
    .trim()
    .min(1, { error: "Description is required" }),
  category: z
    .string({ error: "Category is required" })
    .trim()
    .min(1, { error: "Category is required" }),
  date: z.iso.datetime({ error: "Invalid date, use ISO format" }),
  location: z
    .string({ error: "Location is required" })
    .trim()
    .min(1, { error: "Location is required" }),
  total_seats: z
    .number({ error: "total_seats must be a number" })
    .int({ error: "total_seats must be an integer" })
    .min(1, { error: "Must be at least 1" }),
  price: z
    .number({ error: "price must be a number" })
    .min(0, { error: "Must be 0 or greater" }),
});

export const updateEventSchema = createEventSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    error: "At least one field is required",
  });
