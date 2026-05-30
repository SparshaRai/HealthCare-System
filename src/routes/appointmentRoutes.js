const express = require("express");
const { body, param, query } = require("express-validator");
const Appointment = require("../models/Appointment");
const User = require("../models/User");
const { authorize, protect } = require("../middleware/authMiddleware");
const validateRequest = require("../middleware/validateRequest");
const asyncHandler = require("../utils/asyncHandler");
const writeAuditLog = require("../utils/audit");

const router = express.Router();

const hasOverlap = ({ clinician, startTime, endTime, excludeId }) => {
  const criteria = {
    clinician,
    status: "scheduled",
    startTime: { $lt: endTime },
    endTime: { $gt: startTime }
  };

  if (excludeId) criteria._id = { $ne: excludeId };
  return Appointment.exists(criteria);
};

const canViewAppointment = (user, appointment) =>
  user.role === "admin" || appointment.patient.equals(user._id) || appointment.clinician.equals(user._id);

router.get(
  "/",
  protect,
  [
    query("status").optional().isIn(["scheduled", "cancelled", "completed", "no-show"]),
    query("date").optional().isISO8601()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const filter = {};

    if (req.user.role === "patient") filter.patient = req.user._id;
    if (req.user.role === "clinician") filter.clinician = req.user._id;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.date) {
      const start = new Date(req.query.date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      filter.startTime = { $gte: start, $lt: end };
    }

    const appointments = await Appointment.find(filter)
      .populate("patient", "name email phone")
      .populate("clinician", "name email")
      .sort({ startTime: 1 });

    res.json(appointments);
  })
);

router.post(
  "/",
  protect,
  [
    body("patient").optional().isMongoId(),
    body("clinician").isMongoId(),
    body("startTime").isISO8601(),
    body("endTime").isISO8601(),
    body("reason").trim().notEmpty()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const patientId = req.user.role === "patient" ? req.user._id : req.body.patient;

    if (!patientId) {
      return res.status(400).json({ message: "patient is required" });
    }

    if (req.user.role === "clinician" && !req.user._id.equals(req.body.clinician)) {
      return res.status(403).json({ message: "Clinicians can only book appointments for themselves" });
    }

    const clinician = await User.findOne({ _id: req.body.clinician, role: "clinician", isBlocked: false });
    if (!clinician) {
      return res.status(404).json({ message: "Clinician not found" });
    }

    const startTime = new Date(req.body.startTime);
    const endTime = new Date(req.body.endTime);

    if (endTime <= startTime) {
      return res.status(400).json({ message: "endTime must be after startTime" });
    }

    if (await hasOverlap({ clinician: req.body.clinician, startTime, endTime })) {
      return res.status(409).json({ message: "Appointment slot is already booked" });
    }

    const appointment = await Appointment.create({
      patient: patientId,
      clinician: req.body.clinician,
      startTime,
      endTime,
      reason: req.body.reason
    });

    await writeAuditLog({
      actor: req.user._id,
      action: "appointment.create",
      resource: "Appointment",
      resourceId: appointment._id,
      changes: appointment.toObject(),
      ipAddress: req.ip
    });

    res.status(201).json(appointment);
  })
);

router.patch(
  "/:id",
  protect,
  [param("id").isMongoId(), body("startTime").optional().isISO8601(), body("endTime").optional().isISO8601()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    if (!canViewAppointment(req.user, appointment)) {
      return res.status(403).json({ message: "Forbidden: cannot modify this appointment" });
    }

    const startTime = req.body.startTime ? new Date(req.body.startTime) : appointment.startTime;
    const endTime = req.body.endTime ? new Date(req.body.endTime) : appointment.endTime;

    if (endTime <= startTime) {
      return res.status(400).json({ message: "endTime must be after startTime" });
    }

    if (appointment.status === "scheduled" && (await hasOverlap({ clinician: appointment.clinician, startTime, endTime, excludeId: appointment._id }))) {
      return res.status(409).json({ message: "Appointment slot is already booked" });
    }

    Object.assign(appointment, {
      startTime,
      endTime,
      reason: req.body.reason || appointment.reason
    });
    await appointment.save();

    await writeAuditLog({
      actor: req.user._id,
      action: "appointment.update",
      resource: "Appointment",
      resourceId: appointment._id,
      changes: req.body,
      ipAddress: req.ip
    });

    res.json(appointment);
  })
);

router.patch(
  "/:id/status",
  protect,
  [
    param("id").isMongoId(),
    body("status").isIn(["scheduled", "cancelled", "completed", "no-show"]),
    body("cancellationReason").optional().trim()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    if (!canViewAppointment(req.user, appointment)) {
      return res.status(403).json({ message: "Forbidden: cannot change appointment status" });
    }

    if (["completed", "no-show"].includes(req.body.status) && req.user.role === "patient") {
      return res.status(403).json({ message: "Patients can only cancel appointments" });
    }

    appointment.status = req.body.status;
    appointment.cancellationReason = req.body.cancellationReason;
    await appointment.save();

    await writeAuditLog({
      actor: req.user._id,
      action: "appointment.status",
      resource: "Appointment",
      resourceId: appointment._id,
      changes: req.body,
      ipAddress: req.ip
    });

    res.json(appointment);
  })
);

module.exports = router;
