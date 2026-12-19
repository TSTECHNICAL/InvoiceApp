import mongoose from "mongoose";
import validator from "validator";

const { isLowercase } = validator;

const businessProfileSchema = new mongoose.Schema({
    owner: {type: String, required: true, index: true},
    address: { type: String, required: false, default: "" },
    region: { type: String, required: false, default: "" },
    country: { type: String, required: false, default: "" },
    pin: { type: String, required: false, default: "" },
    businessName: {type: String, required:true},
    email: {type: String, required: false, trim: true, lowercase: true,default:""},
    phone:{type: String, required: false, default: ""},
    taxId:{type: String, required: false, default: ""}, // EIN (US) or VAT (Europe)


    // for images
    logoUrl:{type: String, required: false, default: "null"},
    stampUrl:{type: String, required: false, default: "null"},
    signatureUrl: {type: String, required: false, default:null},


    signatureOwnerName: {type: String, required: false, default:""},
    signatureOwnerTitle:{ type: String, required: false, default:""},

    defaultTaxPercent: {type: Number , required:false, default: 0}, // US sales tax varies by state

},{
    timestamps:true
});

const BusinessProfile = mongoose.models.BusinessProfile || mongoose.model("BusinessProfile", businessProfileSchema);

export default BusinessProfile;