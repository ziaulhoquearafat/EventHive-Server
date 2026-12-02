import { Router } from "express";
import { eventController } from "./event.controller";
import { auth } from "../../middleware/auth.middleware";
import { role } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createEventSchema, updateEventSchema } from "./event.validation";
import { USER_ROLE } from "../../types";

const router = Router();

router.get("/", eventController.getAllEvents);
router.get("/:id", eventController.getSingleEvent);

router.post(
  "/",
  auth,
  role(USER_ROLE.organizer),
  validate(createEventSchema),
  eventController.createEvent,
);

router.patch(
  "/:id",
  auth,
  role(USER_ROLE.organizer),
  validate(updateEventSchema),
  eventController.updateEvent,
);

router.delete(
  "/:id",
  auth,
  role(USER_ROLE.organizer),
  eventController.deleteEvent,
);

export const eventRoute = router;
