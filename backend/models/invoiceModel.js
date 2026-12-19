import mongoose from "mongoose";

const ItemSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
      default: "Item & Services",
    },
    qty: {
      type: Number,
      required: true,
      default: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  {
    _id: false,
  }
);

// Invoice schema
const invoiceSchema = new mongoose.Schema(
  {
    owner: {
      type: String,
      required: true,
      index: true,
    },
    // Unique invoice identifier
    invoiceNumber: {
      type: String,
      required: true,
      index: true,
    },
    issueDate: {
      type: String,
      required: true,
    },
    dueDate: {
      type: String,
      default: "",
    },

    // Business info (separate address fields)
    fromBusinessName: { type: String, default: "" },
    fromEmail: { type: String, default: "" },
    fromAddress: { type: String, default: "" },
    fromRegion: { type: String, default: "" },
    fromCountry: { type: String, default: "" },
    fromPin: { type: String, default: "" },
    fromPhone: { type: String, default: "" },
    fromTaxId: { type: String, default: "" }, // EIN for US, VAT for Europe

    // Client info (separate address fields)
    client: {
      name: { type: String, default: "" },
      email: { type: String, default: "" },
      address: { type: String, default: "" },
      region: { type: String, default: "" },
      country: { type: String, default: "" },
      pin: { type: String, default: "" },
      phone: { type: String, default: "" },
    },

    items: {
      type: [ItemSchema],
      default: [],
    },

    currency: { type: String, default: "USD" },
    status: {
      type: String,
      enum: ["draft", "unpaid", "paid", "overdue"],
      default: "draft",
    },

    // Assets
    logoDataUrl: { type: String, default: null },
    stampDataUrl: { type: String, default: null },
    signatureDataUrl: { type: String, default: null },

    signatureName: { type: String, default: "" },
    signatureTitle: { type: String, default: "" },

    notes: { type: String, default: "" },

    taxPercent: { type: Number, default: 0 },
    discountType: {
      type: String,
      enum: ["percent", "fixed"],
      default: "percent",
    },
    discountValue: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },

    subtotal: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
  },
  {
    timestamps: true,
  }
);

const Invoice =
  mongoose.models.Invoice || mongoose.model("Invoice", invoiceSchema);
export default Invoice;