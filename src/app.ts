import express, {
  type Application,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import { authRoute } from "./modules/auth/auth.route";
import { auth } from "./middleware/auth.middleware";
import { role } from "./middleware/role.middleware";
import { USER_ROLE } from "./types";
import { errorMiddleware } from "./middleware/error.middleware";

const app: Application = express();

app.use(
  cors({
    origin: "http://localhost:3000",
    optionsSuccessStatus: 200,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/v1/auth", authRoute);

app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Welcome to EventHive API",
    author: "Arafat",
  });
});

app.use(errorMiddleware);

export default app;
