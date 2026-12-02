import config from "../../config";
import type { IUser } from "./auth.interface";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { authRepository } from "./auth.repository";
import { AppError } from "../../utils/AppError";

const createUserIntoDB = async (payload: IUser) => {
  const { name, email, password, role } = payload;

  const existingUser = await authRepository.findUserByEmail(email);
  if (existingUser) {
    throw new AppError(409, "Email already registered");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    return await authRepository.createUser(name, email, hashedPassword, role);
  } catch (error) {
    // Eki email diye ek shonge request ashle UNIQUE constraint (23505) dhore
    if ((error as { code?: string }).code === "23505") {
      throw new AppError(409, "Email already registered");
    }
    throw error;
  }
};

const loginUserIntoDB = async (payload: {
  email: string;
  password: string;
}) => {
  const { email, password } = payload;

  const user = await authRepository.findUserByEmail(email);

  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  const matchPassword = await bcrypt.compare(password, user.password);
  if (!matchPassword) {
    throw new AppError(401, "Invalid email or password");
  }

  const jwtPayload = {
    id: user.id,
    role: user.role,
  };

  const token = jwt.sign(jwtPayload, config.jwt_secret!, {
    expiresIn: config.jwt_expires_in,
  });

  const { password: _password, ...safeUser } = user;

  return { token, user: safeUser };
};

export const authService = {
  createUserIntoDB,
  loginUserIntoDB,
};
