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

const app: Application = express();

app.use(
  cors({
    origin: "http://localhost:3000",
    optionsSuccessStatus: 200,
  }),
);
app.use(express.json());
app.use(express.text());
app.use(express.urlencoded({ extended: true }));

app.use("/api/v1/auth", authRoute);

app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Welcome to EventHive API",
    author: "Arafat",
  });
});

// app.get("/me", auth, (req, res) => {
//   res.json({ success: true, data: req.user });
// });

app.get("/organizer-only", auth, role(USER_ROLE.organizer), (req, res) => {
  res.json({ success: true, message: "Welcome organizer" });
});

export default app;
