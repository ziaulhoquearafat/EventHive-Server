import { Router, type Request, type Response } from "express";
import { authController } from "./auth.controller";
import { validate } from "../../middleware/validate.middleware";
import { loginSchema, signUpSchema } from "./auth.validation";

const router = Router();

router.post("/signup", validate(signUpSchema), authController.createUser);
router.post("/login", validate(loginSchema), authController.loginUser);

export const authRoute = router;
