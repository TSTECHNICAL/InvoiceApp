import express from "express";
import { register, login, me } from "../controllers/authController.js";
import { register, login, me, changePassword } from "../controllers/authController.js";
import { requireAuth } from "../middleware/requireAuth.js";

// Add this line alongside your other auth routes:

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.get("/me", requireAuth, me);
authRouter.put("/change-password", requireAuth, changePassword);
export default authRouter;
