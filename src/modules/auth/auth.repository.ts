import { pool } from "../../db";
import type { IUser } from "./auth.interface";

const createUser = async (
  name: string,
  email: string,
  hashedPassword: string,
  role: IUser["role"],
) => {
  const result = await pool.query(
    `
    INSERT INTO users (name, email, password, role)
    VALUES ($1, $2, $3, COALESCE($4, 'attendee'))
    RETURNING id, name, email, role, created_at, updated_at
    `,
    [name, email, hashedPassword, role],
  );
  return result.rows[0];
};

const findUserByEmail = async (email: string) => {
  const result = await pool.query(
    `SELECT id, name, email, password, role FROM users
     WHERE LOWER(email) = LOWER($1)
     ORDER BY (email = $1) DESC
     LIMIT 1`,
    [email],
  );
  return result.rows[0];
};

export const authRepository = {
  createUser,
  findUserByEmail,
};
