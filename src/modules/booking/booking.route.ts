import { Router } from "express";
import { bookingController } from "./booking.controller";
import { auth } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createBookingSchema } from "./booking.validation";

const router = Router();

router.post(
  "/",
  auth,
  validate(createBookingSchema),
  bookingController.createBooking,
);
router.get("/", auth, bookingController.getMyBookings);
router.patch("/:id/cancel", auth, bookingController.cancelBooking);

export const bookingRoute = router;
