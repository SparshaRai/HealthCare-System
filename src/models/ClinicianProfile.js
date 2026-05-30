const mongoose = require("mongoose");

const availabilitySlotSchema = new mongoose.Schema(
  {
    dayOfWeek: { type: Number, min: 0, max: 6, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    slotMinutes: { type: Number, default: 30, min: 10 }
  },
  { _id: false }
);

const clinicianProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    specialty: { type: String, required: true, trim: true },
    qualifications: [{ type: String, trim: true }],
    licenseNumber: { type: String, required: true, unique: true, trim: true },
    bio: String,
    availability: [availabilitySlotSchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model("ClinicianProfile", clinicianProfileSchema);
