import { z } from "zod";

export const signUpSchema = z.object({
  name: z
    .string({ error: "Name is required" })
    .trim()
    .min(1, { error: "Name is required" }),
  email: z.email({ error: "Invalid email address" }),
  password: z
    .string({ error: "Password is required" })
    .min(1, { error: "Password is required" }),
  role: z.enum(["attendee", "organizer"]).optional(),
});

export const loginSchema = z.object({
  email: z.email({ error: "Invalid email address" }),
  password: z
    .string({ error: "Password is required" })
    .min(1, { error: "Password is required" }),
});
