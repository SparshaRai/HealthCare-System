const express = require("express");
const { body, param } = require("express-validator");
const { authorize, protect } = require("../middleware/authMiddleware");
const validateRequest = require("../middleware/validateRequest");
const asyncHandler = require("../utils/asyncHandler");
const MedicalRecord = require("../models/MedicalRecord");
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
      return res.status(403).json({ message: "Forbidden: cannot access this medical record" });
    }

    const records = await MedicalRecord.find({ patient: req.params.patientId })
      .populate("patient", "name email")
      .populate("clinician", "name email")
      .sort({ visitDate: -1 });

    res.json(records);
  })
);

router.post(
  "/",
  protect,
  authorize("clinician", "admin"),
  [
    body("patient").isMongoId(),
    body("clinician").optional().isMongoId(),
    body("visitNotes").trim().notEmpty(),
    body("diagnoses").optional().isArray(),
    body("medications").optional().isArray(),
    body("labResults").optional().isArray()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const clinicianId = req.user.role === "clinician" ? req.user._id : req.body.clinician;

    if (!clinicianId) {
      return res.status(400).json({ message: "clinician is required when admin creates a record" });
    }

    if (req.user.role === "clinician" && !(await canAccessPatient(req.user, req.body.patient))) {
      return res.status(403).json({ message: "Clinician is not assigned to this patient" });
    }

    const record = await MedicalRecord.create({ ...req.body, clinician: clinicianId });
    await writeAuditLog({
      actor: req.user._id,
      action: "emr.create",
      resource: "MedicalRecord",
      resourceId: record._id,
      changes: req.body,
      ipAddress: req.ip
    });

    res.status(201).json(record);
  })
);

router.patch(
  "/:id",
  protect,
  authorize("clinician", "admin"),
  [param("id").isMongoId()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const record = await MedicalRecord.findById(req.params.id);

    if (!record) {
      return res.status(404).json({ message: "Medical record not found" });
    }

    if (req.user.role === "clinician" && !record.clinician.equals(req.user._id)) {
      return res.status(403).json({ message: "Only the assigned clinician can update this record" });
    }

    const allowed = ["visitDate", "visitNotes", "diagnoses", "medications", "labResults", "attachments"];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    Object.assign(record, updates);
    await record.save();

    await writeAuditLog({
      actor: req.user._id,
      action: "emr.update",
      resource: "MedicalRecord",
      resourceId: record._id,
      changes: updates,
      ipAddress: req.ip
    });

    res.json(record);
  })
);

module.exports = router;
