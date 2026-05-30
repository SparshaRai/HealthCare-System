const express = require("express");
const { body, param } = require("express-validator");
const { authorize, protect } = require("../middleware/authMiddleware");
const validateRequest = require("../middleware/validateRequest");
const asyncHandler = require("../utils/asyncHandler");
const Prescription = require("../models/Prescription");
const User = require("../models/User");
const writeAuditLog = require("../utils/audit");

const router = express.Router();

const canAccessPatient = async (user, patientId) => {
  if (user.role === "admin") return true;
  if (user.role === "patient") return user._id.equals(patientId);
  const patient = await User.findById(patientId).select("assignedClinicians");
  return Boolean(patient && patient.assignedClinicians.some((id) => id.equals(user._id)));
};

router.get(
  "/patient/:patientId",
  protect,
  [param("patientId").isMongoId()],
  validateRequest,
  asyncHandler(async (req, res) => {
    if (!(await canAccessPatient(req.user, req.params.patientId))) {
      return res.status(403).json({ message: "Forbidden: cannot access prescriptions" });
    }

    const prescriptions = await Prescription.find({ patient: req.params.patientId })
      .populate("patient", "name email")
      .populate("clinician", "name email")
      .sort({ createdAt: -1 });

    res.json(prescriptions);
  })
);

router.post(
  "/",
  protect,
  authorize("clinician", "admin"),
  [
    body("patient").isMongoId(),
    body("clinician").optional().isMongoId(),
    body("medicines").isArray({ min: 1 }),
    body("medicines.*.name").notEmpty(),
    body("medicines.*.dosage").notEmpty(),
    body("medicines.*.frequency").notEmpty(),
    body("medicines.*.duration").notEmpty()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const clinicianId = req.user.role === "clinician" ? req.user._id : req.body.clinician;

    if (!clinicianId) {
      return res.status(400).json({ message: "clinician is required when admin creates a prescription" });
    }

    if (req.user.role === "clinician" && !(await canAccessPatient(req.user, req.body.patient))) {
      return res.status(403).json({ message: "Clinician is not assigned to this patient" });
    }

    const prescription = await Prescription.create({ ...req.body, clinician: clinicianId });
    await writeAuditLog({
      actor: req.user._id,
      action: "prescription.create",
      resource: "Prescription",
      resourceId: prescription._id,
      changes: req.body,
      ipAddress: req.ip
    });

    res.status(201).json(prescription);
  })
);

router.patch(
  "/:id/fulfill",
  protect,
  authorize("clinician", "admin"),
  [param("id").isMongoId()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const prescription = await Prescription.findById(req.params.id);

    if (!prescription) {
      return res.status(404).json({ message: "Prescription not found" });
    }

    prescription.status = "fulfilled";
    prescription.fulfilledAt = new Date();
    await prescription.save();

    await writeAuditLog({
      actor: req.user._id,
      action: "prescription.fulfill",
      resource: "Prescription",
      resourceId: prescription._id,
      changes: { status: "fulfilled" },
      ipAddress: req.ip
    });

    res.json({ message: "Prescription marked fulfilled", prescription });
  })
);

module.exports = router;
