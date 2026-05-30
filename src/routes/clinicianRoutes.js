const express = require("express");
const { body, param, query } = require("express-validator");
const Appointment = require("../models/Appointment");
const ClinicianProfile = require("../models/ClinicianProfile");
const User = require("../models/User");
const { authorize, protect } = require("../middleware/authMiddleware");
const validateRequest = require("../middleware/validateRequest");
const asyncHandler = require("../utils/asyncHandler");
const writeAuditLog = require("../utils/audit");

const router = express.Router();

router.get(
  "/",
  protect,
  asyncHandler(async (req, res) => {
    const profiles = await ClinicianProfile.find().populate("user", "name email phone isBlocked");
    res.json(profiles);
  })
);

router.get(
  "/me/profile",
  protect,
  authorize("clinician"),
  asyncHandler(async (req, res) => {
    const profile = await ClinicianProfile.findOne({ user: req.user._id }).populate("user", "name email phone");

    if (!profile) {
      return res.status(404).json({ message: "Clinician profile not found" });
    }

    res.json(profile);
  })
);

router.patch(
  "/me/profile",
  protect,
  authorize("clinician"),
  [
    body("specialty").optional().trim().notEmpty(),
    body("qualifications").optional().isArray(),
    body("bio").optional().trim(),
    body("availability").optional().isArray()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const allowed = ["specialty", "qualifications", "bio", "availability"];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    const profile = await ClinicianProfile.findOneAndUpdate({ user: req.user._id }, updates, {
      new: true,
      runValidators: true
    });

    res.json(profile);
  })
);

router.get(
  "/me/patients",
  protect,
  authorize("clinician"),
  asyncHandler(async (req, res) => {
    const patients = await User.find({ role: "patient", assignedClinicians: req.user._id }).select("-password");
    res.json(patients);
  })
);

router.get(
  "/:clinicianId/schedule",
  protect,
  [param("clinicianId").isMongoId(), query("date").optional().isISO8601()],
  validateRequest,
  asyncHandler(async (req, res) => {
    if (req.user.role === "clinician" && !req.user._id.equals(req.params.clinicianId)) {
      return res.status(403).json({ message: "Clinicians can only view their own schedule" });
    }

    const date = req.query.date ? new Date(req.query.date) : new Date();
    date.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setDate(end.getDate() + 1);

    const appointments = await Appointment.find({
      clinician: req.params.clinicianId,
      startTime: { $gte: date, $lt: end }
    })
      .populate("patient", "name email phone")
      .sort({ startTime: 1 });

    res.json(appointments);
  })
);

router.post(
  "/assign",
  protect,
  authorize("admin"),
  [body("patientId").isMongoId(), body("clinicianId").isMongoId()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const [patient, clinician] = await Promise.all([
      User.findOne({ _id: req.body.patientId, role: "patient" }),
      User.findOne({ _id: req.body.clinicianId, role: "clinician" })
    ]);

    if (!patient || !clinician) {
      return res.status(404).json({ message: "Patient or clinician not found" });
    }

    await User.findByIdAndUpdate(patient._id, { $addToSet: { assignedClinicians: clinician._id } });
    await writeAuditLog({
      actor: req.user._id,
      action: "clinician.assign",
      resource: "User",
      resourceId: patient._id,
      changes: req.body,
      ipAddress: req.ip
    });

    res.json({ message: "Patient assigned to clinician" });
  })
);

router.post(
  "/unassign",
  protect,
  authorize("admin"),
  [body("patientId").isMongoId(), body("clinicianId").isMongoId()],
  validateRequest,
  asyncHandler(async (req, res) => {
    await User.findByIdAndUpdate(req.body.patientId, { $pull: { assignedClinicians: req.body.clinicianId } });
    await writeAuditLog({
      actor: req.user._id,
      action: "clinician.unassign",
      resource: "User",
      resourceId: req.body.patientId,
      changes: req.body,
      ipAddress: req.ip
    });

    res.json({ message: "Patient unassigned from clinician" });
  })
);

module.exports = router;
