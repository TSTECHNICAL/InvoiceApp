import mongoose from "mongoose";
import Invoice from "../models/invoiceModel.js";
import path from "path";

const API_BASE = process.env.API_BASE || "http://localhost:4000";

function normalizeDiscountType(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return s === "fixed" || s === "amount" || s === "flat" ? "fixed" : "percent";
}

function computeTotals(
  items = [],
  taxPercent = 0,
  discountType = "percent",
  discountValue = 0
) {
  const safe = Array.isArray(items) ? items.filter(Boolean) : [];
  const subtotal = safe.reduce(
    (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0),
    0
  );

  const type = normalizeDiscountType(discountType);
  const rawDiscount = Math.max(0, parseFloat(discountValue) || 0);
  const discountAmount =
    type === "percent"
      ? Math.min(subtotal, (subtotal * Math.min(rawDiscount, 100)) / 100)
      : Math.min(subtotal, rawDiscount);

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const tax = (taxableAmount * (Number(taxPercent) || 0)) / 100;
  const total = taxableAmount + tax;

  return { subtotal, discountAmount, taxableAmount, tax, total };
}

function parseItemField(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return [];
    }
  }
  return [];
}

function isObjectIdString(val) {
  return typeof val === "string" && /^[0-9a-fA-F]{24}$/.test(val);
}

function uploadedFilesToUrls(req) {
  const urls = {};
  if (!req.files) return urls;

  const mapping = {
    logoName: "logoDataUrl",
    stampName: "stampDataUrl",
    signatureNameMeta: "signatureDataUrl",
    logo: "logoDataUrl",
    stamp: "stampDataUrl",
    signature: "signatureDataUrl",
  };

  Object.keys(mapping).forEach((field) => {
    const arr = req.files[field];
    if (Array.isArray(arr) && arr[0]) {
      const filename =
        arr[0].filename || (arr[0].path && path.basename(arr[0].path));
      if (filename) {
        urls[mapping[field]] = `${API_BASE}/uploads/${filename}`;
      }
    }
  });

  return urls;
}

function sanitizeItems(rawItems) {
  const items = Array.isArray(rawItems) ? rawItems : [];

  return items
    .filter((item) => item && typeof item === "object")
    .map((item, index) => {
      const parsedQty = Number(item?.qty ?? 1);
      const parsedPrice = Number(item?.unitPrice ?? 0);
      const rawDesc =
        typeof item?.description === "string" ? item.description.trim() : "";

      return {
        id: item?.id ? String(item.id) : String(index + 1),
        description: rawDesc || "Item & Services",
        qty: Number.isFinite(parsedQty) && parsedQty >= 0 ? parsedQty : 1,
        unitPrice:
          Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0,
      };
    });
}

function normalizeClient(clientValue) {
  if (typeof clientValue === "string" && clientValue.trim()) {
    return {
      name: clientValue.trim(),
      email: "",
      address: "",
      region: "",
      country: "",
      pin: "",
      phone: "",
    };
  }

  if (clientValue && typeof clientValue === "object") {
    return {
      name: clientValue.name ? String(clientValue.name).trim() : "",
      email: clientValue.email ? String(clientValue.email).trim() : "",
      address: clientValue.address ? String(clientValue.address).trim() : "",
      region:
        clientValue.region || clientValue.state
          ? String(clientValue.region ?? clientValue.state).trim()
          : "",
      country: clientValue.country ? String(clientValue.country).trim() : "",
      pin:
        clientValue.pin || clientValue.zip || clientValue.postalCode
          ? String(
              clientValue.pin ?? clientValue.zip ?? clientValue.postalCode
            ).trim()
          : "",
      phone: clientValue.phone ? String(clientValue.phone).trim() : "",
    };
  }

  return {
    name: "",
    email: "",
    address: "",
    region: "",
    country: "",
    pin: "",
    phone: "",
  };
}

async function generateUniqueInvoiceNumber(attempts = 8) {
  for (let i = 0; i < attempts; i++) {
    const ts = Date.now().toString();
    const suffix = Math.floor(Math.random() * 900000)
      .toString()
      .padStart(6, "0");
    const candidate = `INV-${ts.slice(-6)}-${suffix}`;

    const exists = await Invoice.exists({ invoiceNumber: candidate });
    if (!exists) return candidate;

    await new Promise((resolve) => setTimeout(resolve, 2));
  }

  return new mongoose.Types.ObjectId().toString();
}

// CREATE
export async function createInvoice(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const body = req.body || {};
    const parsedItems = Array.isArray(body.items)
      ? body.items
      : parseItemField(body.items);
    const items = sanitizeItems(parsedItems);

    if (!items.length) {
      return res.status(400).json({
        success: false,
        message: "At least one invoice item is required.",
      });
    }

    const taxPercent = Number(body.taxPercent ?? body.defaultTaxPercent ?? 0) || 0;
    const discountType = normalizeDiscountType(body.discountType);
    const discountValue = Math.max(0, parseFloat(body.discountValue) || 0);

    const totals = computeTotals(items, taxPercent, discountType, discountValue);
    const fileUrls = uploadedFilesToUrls(req);

    const invoiceNumberProvided =
      typeof body.invoiceNumber === "string" && body.invoiceNumber.trim()
        ? String(body.invoiceNumber).trim()
        : null;

    if (invoiceNumberProvided) {
      const duplicate = await Invoice.exists({
        invoiceNumber: invoiceNumberProvided,
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "Invoice number already exists",
        });
      }
    }

    const invoiceNumber =
      invoiceNumberProvided || (await generateUniqueInvoiceNumber());

    const doc = new Invoice({
      _id: new mongoose.Types.ObjectId(),
      owner: userId,
      invoiceNumber,
      issueDate: body.issueDate || new Date().toISOString().slice(0, 10),
      dueDate: body.dueDate || "",
      fromBusinessName: body.fromBusinessName || "",
      fromEmail: body.fromEmail || "",
      fromAddress: body.fromAddress || "",
      fromRegion: body.fromRegion || body.fromState || "",
      fromCountry: body.fromCountry || "",
      fromPin: body.fromPin || body.fromZip || "",
      fromPhone: body.fromPhone || "",
      fromTaxId: body.fromTaxId || body.fromGst || "",
      client: normalizeClient(body.client),
      items,
      subtotal: totals.subtotal,
      discountType,
      discountValue,
      discountAmount: totals.discountAmount,
      taxPercent,
      tax: totals.tax,
      total: totals.total,
      currency: body.currency || "USD",
      status: body.status ? String(body.status).toLowerCase() : "draft",
      logoDataUrl:
        fileUrls.logoDataUrl || body.logoDataUrl || body.logo || null,
      stampDataUrl:
        fileUrls.stampDataUrl || body.stampDataUrl || body.stamp || null,
      signatureDataUrl:
        fileUrls.signatureDataUrl ||
        body.signatureDataUrl ||
        body.signature ||
        null,
      signatureName: body.signatureName || "",
      signatureTitle: body.signatureTitle || "",
      notes: body.notes || body.aiSource || "",
    });

    let saved = null;
    let attempts = 0;

    while (attempts < 6) {
      try {
        saved = await doc.save();
        break;
      } catch (err) {
        if (
          err &&
          err.code === 11000 &&
          err.keyPattern &&
          err.keyPattern.invoiceNumber
        ) {
          attempts++;
          doc.invoiceNumber = await generateUniqueInvoiceNumber();
          continue;
        }
        throw err;
      }
    }

    if (!saved) {
      return res.status(500).json({
        success: false,
        message: "Failed to create invoice",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Invoice created",
      data: saved,
    });
  } catch (err) {
    console.error("createInvoice error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
      detail: err?.message || String(err),
    });
  }
}

// GET ALL
export async function getInvoices(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const q = { owner: userId };

    if (req.query.status) q.status = req.query.status;
    if (req.query.invoiceNumber) q.invoiceNumber = req.query.invoiceNumber;

    if (req.query.search) {
      const search = req.query.search.trim();
      q.$or = [
        { fromEmail: { $regex: search, $options: "i" } },
        { "client.email": { $regex: search, $options: "i" } },
        { "client.name": { $regex: search, $options: "i" } },
        { invoiceNumber: { $regex: search, $options: "i" } },
      ];
    }

    const invoices = await Invoice.find(q).sort({ createdAt: -1 }).lean();

    return res.status(200).json({
      success: true,
      data: invoices,
    });
  } catch (err) {
    console.error("GETINVOICE ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}

// GET BY ID
export async function getInvoiceById(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const { id } = req.params;
    const inv = isObjectIdString(id)
      ? await Invoice.findById(id)
      : await Invoice.findOne({ invoiceNumber: id });

    if (!inv) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    if (inv.owner && String(inv.owner) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden",
      });
    }

    return res.status(200).json({
      success: true,
      data: inv,
    });
  } catch (err) {
    console.error("GETINVOICEBYID ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}

// UPDATE
export async function updateInvoice(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const { id } = req.params;
    const body = req.body || {};

    const query = isObjectIdString(id)
      ? { _id: id, owner: userId }
      : { invoiceNumber: id, owner: userId };

    const existing = await Invoice.findOne(query);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    if (
      body.invoiceNumber &&
      String(body.invoiceNumber).trim() !== existing.invoiceNumber
    ) {
      const conflict = await Invoice.findOne({
        invoiceNumber: String(body.invoiceNumber).trim(),
      });
      if (conflict && String(conflict._id) !== String(existing._id)) {
        return res.status(409).json({
          success: false,
          message: "Invoice number already exists",
        });
      }
    }

    const parsedItems =
      body.items !== undefined
        ? Array.isArray(body.items)
          ? body.items
          : parseItemField(body.items)
        : existing.items;

    const items = sanitizeItems(parsedItems);
    if (!items.length) {
      return res.status(400).json({
        success: false,
        message: "At least one invoice item is required.",
      });
    }

    const taxPercent =
      Number(
        body.taxPercent ?? body.defaultTaxPercent ?? existing.taxPercent ?? 0
      ) || 0;

    const discountType = normalizeDiscountType(
      body.discountType !== undefined
        ? body.discountType
        : existing.discountType
    );

    const rawDiscountValue =
      body.discountValue !== undefined && body.discountValue !== null
        ? body.discountValue
        : existing.discountValue;
    const discountValue = Math.max(0, parseFloat(rawDiscountValue) || 0);

    const totals = computeTotals(items, taxPercent, discountType, discountValue);
    const fileUrls = uploadedFilesToUrls(req);

    const update = {
      invoiceNumber: body.invoiceNumber
        ? String(body.invoiceNumber).trim()
        : existing.invoiceNumber,
      issueDate: body.issueDate ?? existing.issueDate,
      dueDate: body.dueDate ?? existing.dueDate,
      fromBusinessName: body.fromBusinessName ?? existing.fromBusinessName,
      fromEmail: body.fromEmail ?? existing.fromEmail,
      fromAddress: body.fromAddress ?? existing.fromAddress,
      fromRegion:
        body.fromRegion ?? body.fromState ?? existing.fromRegion ?? "",
      fromCountry: body.fromCountry ?? existing.fromCountry ?? "",
      fromPin: body.fromPin ?? body.fromZip ?? existing.fromPin ?? "",
      fromPhone: body.fromPhone ?? existing.fromPhone,
      fromTaxId:
        body.fromTaxId ??
        body.fromGst ??
        existing.fromTaxId ??
        existing.fromGst,
      client:
        body.client !== undefined
          ? normalizeClient(body.client)
          : existing.client,
      items,
      subtotal: totals.subtotal,
      discountType,
      discountValue,
      discountAmount: totals.discountAmount,
      taxPercent,
      tax: totals.tax,
      total: totals.total,
      currency: body.currency ?? existing.currency,
      status: body.status
        ? String(body.status).toLowerCase()
        : existing.status,
      logoDataUrl:
        fileUrls.logoDataUrl ??
        body.logoDataUrl ??
        body.logo ??
        existing.logoDataUrl,
      stampDataUrl:
        fileUrls.stampDataUrl ??
        body.stampDataUrl ??
        body.stamp ??
        existing.stampDataUrl,
      signatureDataUrl:
        fileUrls.signatureDataUrl ??
        body.signatureDataUrl ??
        body.signature ??
        existing.signatureDataUrl,
      signatureName: body.signatureName ?? existing.signatureName,
      signatureTitle: body.signatureTitle ?? existing.signatureTitle,
      notes: body.notes ?? body.aiSource ?? existing.notes,
    };

    const updated = await Invoice.findByIdAndUpdate(
      existing._id,
      { $set: update },
      { new: true, runValidators: true }
    );

    return res.status(200).json({
      success: true,
      message: "Invoice updated",
      data: updated,
    });
  } catch (err) {
    console.error("updateInvoice error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
      detail: err?.message || String(err),
    });
  }
}

// DELETE
export async function deleteInvoice(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const { id } = req.params;
    const query = isObjectIdString(id)
      ? { _id: id, owner: userId }
      : { invoiceNumber: id, owner: userId };

    const found = await Invoice.findOne(query);
    if (!found) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    await Invoice.deleteOne({ _id: found._id });

    return res.status(200).json({
      success: true,
      message: "Invoice deleted",
    });
  } catch (err) {
    console.error("DELETEINVOICE ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}