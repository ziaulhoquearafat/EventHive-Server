import config from "../../config";
import { pool } from "../../db";
import type { IUser } from "./auth.interface";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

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

const loginUserIntoDB = async (payload: {
  email: string;
  password: string;
}) => {
  const { email, password } = payload;

  const user = await pool.query(
    `
    SELECT id, name, email, password, role FROM users WHERE email=$1
    `,
    [email],
  );
  // console.log(user);

  if (user.rowCount === 0) {
    throw new Error("Invalid email or password");
  }

  const matchPassword = await bcrypt.compare(password, user.rows[0].password);
  if (!matchPassword) {
    throw new Error("Invalid email or password");
  }

  const jwtPayload = {
    id: user.rows[0].id,
    role: user.rows[0].role,
  };

  const token = jwt.sign(jwtPayload, config.jwt_secret!, {
    expiresIn: config.jwt_expires_in,
  });

  // console.log("token", token);

  return { token: token, user: user.rows[0] };
};

export const authService = {
  createUserIntoDB,
  loginUserIntoDB,
};
