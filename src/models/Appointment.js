const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    clinician: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    startTime: { type: Date, required: true, index: true },
    endTime: { type: Date, required: true, index: true },
    reason: { type: String, required: true },
    status: {
      type: String,
      enum: ["scheduled", "cancelled", "completed", "no-show"],
      default: "scheduled",
      index: true
    },
    cancellationReason: String
  },
  { timestamps: true }
);

appointmentSchema.index(
  { clinician: 1, startTime: 1, endTime: 1 },
  { unique: true, partialFilterExpression: { status: "scheduled" } }
);

module.exports = mongoose.model("Appointment", appointmentSchema);
