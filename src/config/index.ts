import dotenv from "dotenv";
import path from "path";
import type { SignOptions } from "jsonwebtoken";

dotenv.config({
  path: path.join(process.cwd(), ".env"),
});

// "7d", "1h", "2 days" ba shudhu second ("604800"), sob-i cholbe. Bhul value hole 7 din.
const parseExpiresIn = (value = ""): NonNullable<SignOptions["expiresIn"]> => {
  const text = value.trim();
  if (/^\d+$/.test(text)) return Number(text);
  if (/^\d+\s*(s|m|h|d|w|y|seconds?|minutes?|hours?|days?|weeks?|years?)$/i.test(text)) {
    return text as NonNullable<SignOptions["expiresIn"]>;
  }
  return "7d";
};

const config = {
  port: Number(process.env.PORT),
  connection_string: process.env.DATABASE_URL,
  jwt_secret: process.env.JWT_SECRET,
  jwt_expires_in: parseExpiresIn(process.env.JWT_EXPIRES_IN),
};

export default config;
