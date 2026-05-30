const mongoose = require("mongoose");

const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    dosage: { type: String, required: true },
    frequency: { type: String, required: true },
    duration: { type: String, required: true },
    notes: String
  },
  { _id: false }
);

const prescriptionSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    clinician: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    medicines: { type: [medicineSchema], required: true },
    notes: String,
    status: { type: String, enum: ["active", "fulfilled"], default: "active", index: true },
    fulfilledAt: Date
  },
  { timestamps: true }
);

module.exports = mongoose.model("Prescription", prescriptionSchema);
