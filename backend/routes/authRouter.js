import express from "express";
import {
  register,
  login,
  me,
  changePassword,
} from "../controllers/authController.js";
import { requireAuth } from "../middleware/requireAuth.js";

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.get("/me", requireAuth, me);
authRouter.put("/change-password", requireAuth, changePassword);

export default authRouter;
