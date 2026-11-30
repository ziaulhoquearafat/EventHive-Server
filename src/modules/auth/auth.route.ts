import { Router, type Request, type Response } from "express";
import { authController } from "./auth.controller";

const router = Router();

router.post("/signup", authController.createUser);

export const authRoute = router;
