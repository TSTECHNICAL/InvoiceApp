import mongoose from "mongoose";
import User from "../models/userModel.js";
import Invoice from "../models/invoiceModel.js";
import BusinessProfile from "../models/businessProfileModel.js";

function pageParams(req) {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

function isObjectId(value) {
  return mongoose.isValidObjectId(value);
}

export async function summary(req, res) {
  try {
    const [users, invoices, businesses, revenue] = await Promise.all([
      User.countDocuments(),
      Invoice.countDocuments(),
      BusinessProfile.countDocuments(),
      Invoice.aggregate([
        { $group: { _id: null, total: { $sum: { $ifNull: ["$total", 0] } } } },
      ]),
    ]);

    return res.json({
      success: true,
      data: {
        users,
        invoices,
        businesses,
        invoiceTotal: revenue[0]?.total || 0,
      },
    });
  } catch (err) {
    console.error("admin summary error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function listUsers(req, res) {
  try {
    const { page, limit, skip } = pageParams(req);
    const q = String(req.query.q || "").trim();
    const filter = q
      ? {
          $or: [
            { name: { $regex: q, $options: "i" } },
            { email: { $regex: q, $options: "i" } },
            { role: { $regex: q, $options: "i" } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      User.find(filter)
        .select("_id name email role createdAt updatedAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: { items, page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error("admin users error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function updateUser(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ success: false, message: "Invalid user id" });

    const { name, email, role } = req.body || {};
    const update = {};
    if (name !== undefined) update.name = String(name).trim();
    if (email !== undefined) update.email = String(email).trim().toLowerCase();
    if (role !== undefined) {
      if (!["user", "admin"].includes(role)) {
        return res.status(400).json({ success: false, message: "Invalid role" });
      }
      update.role = role;
    }

    if (id === req.userId && update.role === "user") {
      return res.status(400).json({
        success: false,
        message: "You cannot remove your own admin role from this screen.",
      });
    }

    const updated = await User.findByIdAndUpdate(id, update, { new: true, runValidators: true })
      .select("_id name email role createdAt updatedAt")
      .lean();

    if (!updated) return res.status(404).json({ success: false, message: "User not found" });
    return res.json({ success: true, data: updated });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ success: false, message: "Email already in use" });
    }
    console.error("admin update user error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ success: false, message: "Invalid user id" });
    if (id === req.userId) {
      return res.status(400).json({ success: false, message: "You cannot delete your own admin account." });
    }

    const deleted = await User.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ success: false, message: "User not found" });

    await Promise.all([
      Invoice.deleteMany({ owner: id }),
      BusinessProfile.deleteMany({ owner: id }),
    ]);

    return res.json({ success: true, message: "User and associated records deleted" });
  } catch (err) {
    console.error("admin delete user error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function listInvoices(req, res) {
  try {
    const { page, limit, skip } = pageParams(req);
    const q = String(req.query.q || "").trim();
    const filter = q
      ? {
          $or: [
            { invoiceNumber: { $regex: q, $options: "i" } },
            { "client.name": { $regex: q, $options: "i" } },
            { "client.email": { $regex: q, $options: "i" } },
            { owner: { $regex: q, $options: "i" } },
            { status: { $regex: q, $options: "i" } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      Invoice.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Invoice.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: { items, page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error("admin invoices error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function updateInvoice(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ success: false, message: "Invalid invoice id" });

    const body = req.body || {};
    const existing = await Invoice.findById(id);
    if (!existing) return res.status(404).json({ success: false, message: "Invoice not found" });

    const items = Array.isArray(body.items) ? body.items : existing.items;
    const taxPercent = Number(body.taxPercent ?? existing.taxPercent ?? 0);

    const subtotal = items.reduce(
      (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0),
      0
    );
    const tax = (subtotal * taxPercent) / 100;
    const total = subtotal + tax;

    const update = {
      invoiceNumber: body.invoiceNumber ?? existing.invoiceNumber,
      issueDate: body.issueDate ?? existing.issueDate,
      dueDate: body.dueDate ?? existing.dueDate,
      fromBusinessName: body.fromBusinessName ?? existing.fromBusinessName,
      fromEmail: body.fromEmail ?? existing.fromEmail,
      fromAddress: body.fromAddress ?? existing.fromAddress,
      fromPhone: body.fromPhone ?? existing.fromPhone,
      fromTaxId: body.fromTaxId ?? existing.fromTaxId,
      client: {
        name: body.client?.name ?? existing.client?.name ?? "",
        email: body.client?.email ?? existing.client?.email ?? "",
        address: body.client?.address ?? existing.client?.address ?? "",
        phone: body.client?.phone ?? existing.client?.phone ?? "",
      },
      items,
      currency: body.currency ?? existing.currency ?? "USD",
      status: body.status ?? existing.status ?? "draft",
      taxPercent,
      subtotal,
      tax,
      total,
      signatureName: body.signatureName ?? existing.signatureName,
      signatureTitle: body.signatureTitle ?? existing.signatureTitle,
    };

    const updated = await Invoice.findByIdAndUpdate(id, update, { new: true, runValidators: true });
    return res.json({ success: true, data: updated, message: "Invoice updated successfully" });
  } catch (err) {
    console.error("admin update invoice error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function deleteInvoice(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ success: false, message: "Invalid invoice id" });
    const deleted = await Invoice.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ success: false, message: "Invoice not found" });
    return res.json({ success: true, message: "Invoice deleted" });
  } catch (err) {
    console.error("admin delete invoice error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function listBusinesses(req, res) {
  try {
    const { page, limit, skip } = pageParams(req);
    const q = String(req.query.q || "").trim();
    const filter = q
      ? {
          $or: [
            { businessName: { $regex: q, $options: "i" } },
            { email: { $regex: q, $options: "i" } },
            { phone: { $regex: q, $options: "i" } },
            { taxId: { $regex: q, $options: "i" } },
            { owner: { $regex: q, $options: "i" } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      BusinessProfile.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      BusinessProfile.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: { items, page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error("admin businesses error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function updateBusiness(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ success: false, message: "Invalid business id" });

    const body = req.body || {};
    const updated = await BusinessProfile.findByIdAndUpdate(id, body, {
      new: true,
      runValidators: true,
    });

    if (!updated) return res.status(404).json({ success: false, message: "Business profile not found" });
    return res.json({ success: true, data: updated, message: "Business profile updated successfully" });
  } catch (err) {
    console.error("admin update business error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}

export async function deleteBusiness(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ success: false, message: "Invalid business profile id" });
    const deleted = await BusinessProfile.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ success: false, message: "Business profile not found" });
    return res.json({ success: true, message: "Business profile deleted" });
  } catch (err) {
    console.error("admin delete business error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
}