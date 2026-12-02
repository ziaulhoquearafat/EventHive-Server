import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";

export const errorMiddleware = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }

  // express.json() er error (bhanga JSON, boro body) client-er bhul, tai 4xx
  const { type, status, code } = err as Error & {
    type?: string;
    status?: number;
    code?: string;
  };
  if (type && status && status >= 400 && status < 500) {
    return res.status(status).json({
      success: false,
      message: "Invalid request body",
    });
  }

  // PostgreSQL 22003: number column-er limit-er baire (jemon onek boro total_price)
  if (code === "22003") {
    return res.status(400).json({
      success: false,
      message: "Value is out of range",
    });
  }

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};
