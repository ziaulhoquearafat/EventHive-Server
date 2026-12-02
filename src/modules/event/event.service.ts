import { AppError } from "../../utils/AppError";
import type { ICreateEvent, IUpdateEvent } from "./event.interface";
import { eventRepository } from "./event.repository";

const createEventIntoDB = async (payload: ICreateEvent, organizerId: number) => {
  return await eventRepository.createEvent(payload, organizerId);
};

const getAllEventsFromDB = async (search?: string) => {
  return await eventRepository.getAllEvents(search?.trim());
};

const getSingleEventFromDB = async (id: number) => {
  const event = await eventRepository.getEventWithOrganizer(id);
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  return event;
};

const updateEventIntoDB = async (
  id: number,
  userId: number,
  payload: IUpdateEvent,
) => {
  return await eventRepository.withLockedEvent(id, async (event, client) => {
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id !== userId) {
      throw new AppError(403, "You are not the owner of this event");
    }

    const fields: Record<string, unknown> = { ...payload };

    if (payload.total_seats !== undefined) {
      const sold = await eventRepository.getSoldTickets(id, client);
      const availableSeats = payload.total_seats - sold;
      if (availableSeats < 0) {
        throw new AppError(
          400,
          "total_seats cannot be less than tickets already sold",
        );
      }
      fields.available_seats = availableSeats;
    }

    return await eventRepository.updateEvent(id, fields, client);
  });
};

const deleteEventFromDB = async (id: number, userId: number) => {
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

export const eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventIntoDB,
  deleteEventFromDB,
};
