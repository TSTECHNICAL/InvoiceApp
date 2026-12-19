import BusinessProfile from "../models/businessProfileModel.js";

const API_BASE = process.env.API_BASE || "http://localhost:4000";

function uploadedFilesToUrls(req) {
  const urls = {};
  if (!req.files) return urls;

  const logoArr = req.files.logo || req.files.logoName || [];
  const stampArr = req.files.stamp || req.files.stampName || [];
  const sigArr = req.files.signature || req.files.signatureNameMeta || [];

  if (logoArr[0]) urls.logoUrl = `${API_BASE}/uploads/${logoArr[0].filename}`;
  if (stampArr[0]) urls.stampUrl = `${API_BASE}/uploads/${stampArr[0].filename}`;
  if (sigArr[0]) urls.signatureUrl = `${API_BASE}/uploads/${sigArr[0].filename}`;

  return urls;
}

function cleanUrlValue(val) {
  if (val === undefined) return undefined;
  if (val === null || val === "" || val === "null" || String(val).startsWith("blob:")) {
    return null;
  }
  return val;
}

export async function createBusinessProfile(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const body = req.body || {};
    const fileUrls = uploadedFilesToUrls(req);

    const profile = new BusinessProfile({
      owner: userId,
      businessName: body.businessName || "ABC Solutions",
      email: body.email || "",
      address: body.street ?? body.address ?? "",
      region: body.region ?? body.state ?? "",
      country: body.country ?? "",
      pin: body.pin ?? "",
      phone: body.phone || "",
      taxId: body.taxId || body.gst || "",
      logoUrl: fileUrls.logoUrl || cleanUrlValue(body.logoUrl) || null,
      stampUrl: fileUrls.stampUrl || cleanUrlValue(body.stampUrl) || null,
      signatureUrl: fileUrls.signatureUrl || cleanUrlValue(body.signatureUrl) || null,
      signatureOwnerName: body.signatureOwnerName || "",
      signatureOwnerTitle: body.signatureOwnerTitle || "",
      defaultTaxPercent:
        body.defaultTaxPercent !== undefined ? Number(body.defaultTaxPercent) || 0 : 0,
    });

    const saved = await profile.save();
    return res.status(201).json({
      success: true,
      data: saved,
      message: "Business Profile Created",
    });
  } catch (err) {
    console.error("CreateBusinessProfile error:", err);
    return res.status(500).json({ success: false, message: "Server Error" });
  }
}

export async function updateBusinessProfile(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const { id } = req.params;
    const body = req.body || {};
    const fileUrls = uploadedFilesToUrls(req);

    const existing = await BusinessProfile.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Business profile not found" });
    }

    if (existing.owner.toString() !== String(userId)) {
      return res.status(403).json({ success: false, message: "Forbidden: Not your profile." });
    }

    const update = {};
    if (body.businessName !== undefined) update.businessName = body.businessName;
    if (body.email !== undefined) update.email = body.email;

    if (body.street !== undefined) update.address = body.street;
    else if (body.address !== undefined) update.address = body.address;

    if (body.region !== undefined) update.region = body.region;
    else if (body.state !== undefined) update.region = body.state;

    if (body.country !== undefined) update.country = body.country;
    if (body.pin !== undefined) update.pin = body.pin;

    if (body.phone !== undefined) update.phone = body.phone;
    if (body.taxId !== undefined) update.taxId = body.taxId;
    else if (body.gst !== undefined) update.taxId = body.gst;

    if (fileUrls.logoUrl) update.logoUrl = fileUrls.logoUrl;
    else if (body.logoUrl !== undefined) update.logoUrl = cleanUrlValue(body.logoUrl);

    if (fileUrls.stampUrl) update.stampUrl = fileUrls.stampUrl;
    else if (body.stampUrl !== undefined) update.stampUrl = cleanUrlValue(body.stampUrl);

    if (fileUrls.signatureUrl) update.signatureUrl = fileUrls.signatureUrl;
    else if (body.signatureUrl !== undefined) update.signatureUrl = cleanUrlValue(body.signatureUrl);

    if (body.signatureOwnerName !== undefined) update.signatureOwnerName = body.signatureOwnerName;
    if (body.signatureOwnerTitle !== undefined) update.signatureOwnerTitle = body.signatureOwnerTitle;
    if (body.defaultTaxPercent !== undefined) {
      update.defaultTaxPercent = Number(body.defaultTaxPercent) || 0;
    }

    const updated = await BusinessProfile.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    );

    return res.status(200).json({
      success: true,
      data: updated,
      message: "Profile updated",
    });
  } catch (err) {
    console.error("UpdateBusinessProfile error:", err);
    return res.status(500).json({ success: false, message: "Server Error" });
  }
}

export async function getMyBusinessProfile(req, res) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    const profile = await BusinessProfile.findOne({ owner: userId }).lean();
    if (!profile) {
      return res.status(204).end();
    }
    return res.status(200).json({ success: true, data: profile });
  } catch (err) {
    console.error("GetMyBusinessProfile error:", err);
    return res.status(500).json({ success: false, message: "Server Error" });
  }
}