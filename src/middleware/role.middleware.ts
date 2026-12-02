import type { NextFunction, Request, Response } from "express";
import type { Role } from "../types";

export const role = (...roles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // console.log(req.user);
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!roles.includes(req.user.role as Role)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden",
      });
    }
    next();
  };
};
