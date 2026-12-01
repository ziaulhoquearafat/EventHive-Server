import { pool } from "../../db";
import type { IUser } from "./auth.interface";
import bcrypt from "bcrypt";

const createUserIntoDB = async (payload: IUser) => {
  const { name, email, password, role } = payload;

  const hashedPassword = await bcrypt.hash(password, 10);

  const result = await pool.query(
    `
    INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, COALESCE($4, 'attendee')) returning id, name, email, role, created_at, updated_at
  `,
    [name, email, hashedPassword, role],
  );
  // console.log(result.rows[0]);
  return result;
};

export const authService = {
  createUserIntoDB,
};
