import express from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  summary,
  listUsers,
  updateUser,
  deleteUser,
  listInvoices,
  updateInvoice,
  deleteInvoice,
  listBusinesses,
  updateBusiness,
  deleteBusiness,
} from "../controllers/adminController.js";

const adminRouter = express.Router();
adminRouter.use(requireAuth);

// Admin summary
adminRouter.get("/summary", summary);

// Admin Users
adminRouter.get("/users", listUsers);
adminRouter.patch("/users/:id", updateUser);
adminRouter.delete("/users/:id", deleteUser);

// Admin Invoices
adminRouter.get("/invoices", listInvoices);
adminRouter.patch("/invoices/:id", updateInvoice);
adminRouter.delete("/invoices/:id", deleteInvoice);

// Admin Business Profiles
adminRouter.get("/business-profiles", listBusinesses);
adminRouter.patch("/business-profiles/:id", updateBusiness);
adminRouter.delete("/business-profiles/:id", deleteBusiness);

export default adminRouter;