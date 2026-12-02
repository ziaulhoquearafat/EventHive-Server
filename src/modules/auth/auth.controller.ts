import type { Request, Response } from "express";
import { authService } from "./auth.service";

const createUser = async (req: Request, res: Response) => {

  const result = await authService.createUserIntoDB(req.body);
    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: result,
    });
};

const loginUser = async (req: Request, res: Response) => {

      const result = await authService.loginUserIntoDB(req.body);

    const { id, name, email, role } = result.user;
    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        token: result.token,
        user: {
          id,
          name,
          email,
          role,
        },
      },
    });
};

export const authController = {
  createUser,
  loginUser,
};
