import { AppError } from "../../utils/AppError";
import { eventRepository } from "../event/event.repository";
import type { ICreateBooking } from "./booking.interface";
import { bookingRepository } from "./booking.repository";

const createBookingIntoDB = async (payload: ICreateBooking, userId: number) => {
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
    tickets_booked,
  );

  // Check-er por-o seat shesh hoye gele (race condition)
  if (!booking) {
    throw new AppError(400, "Insufficient available seats for this event");
  }

  return booking;
};

const getMyBookingsFromDB = async (userId: number) => {
  return await bookingRepository.getBookingsByUser(userId);
};

const cancelBookingIntoDB = async (id: number, userId: number) => {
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

export const bookingService = {
  createBookingIntoDB,
  getMyBookingsFromDB,
  cancelBookingIntoDB,
};
