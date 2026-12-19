import express from "express";
import { requireAuth, requireAdmin } from "../middleware/requireAuth.js";
import {
  summary,
  listUsers,
  updateUser,
  deleteUser,
  listInvoices,
  deleteInvoice,
  listBusinesses,
  deleteBusiness,
} from "../controllers/adminController.js";

const adminRouter = express.Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/summary", summary);
adminRouter.get("/users", listUsers);
adminRouter.patch("/users/:id", updateUser);
adminRouter.delete("/users/:id", deleteUser);
adminRouter.get("/invoices", listInvoices);
adminRouter.delete("/invoices/:id", deleteInvoice);
adminRouter.get("/business-profiles", listBusinesses);
adminRouter.delete("/business-profiles/:id", deleteBusiness);

export default adminRouter;
