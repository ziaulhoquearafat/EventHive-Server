import { Router, type Request, type Response } from "express";
import { authController } from "./auth.controller";
import { validate } from "../../middleware/validate.middleware";
import { signUpSchema } from "./auth.validation";

const router = Router();

router.post("/signup", validate(signUpSchema), authController.createUser);

export const authRoute = router;
