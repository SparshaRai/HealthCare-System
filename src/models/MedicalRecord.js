const mongoose = require("mongoose");

const medicalRecordSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    clinician: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    visitDate: { type: Date, default: Date.now },
    visitNotes: { type: String, required: true },
    diagnoses: [{ type: String, trim: true }],
    medications: [{ type: String, trim: true }],
    labResults: [
      {
        testName: String,
        result: String,
        unit: String,
        referenceRange: String,
        testedAt: Date
      }
    ],
    attachments: [{ label: String, url: String }]
  },
  { timestamps: true }
);

module.exports = mongoose.model("MedicalRecord", medicalRecordSchema);
