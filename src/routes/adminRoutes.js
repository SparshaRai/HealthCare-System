const express = require("express");
const { body, query, param } = require("express-validator");
const Appointment = require("../models/Appointment");
const AuditLog = require("../models/AuditLog");
const ClinicianProfile = require("../models/ClinicianProfile");
const User = require("../models/User");
const { authorize, protect } = require("../middleware/authMiddleware");
const validateRequest = require("../middleware/validateRequest");
const asyncHandler = require("../utils/asyncHandler");
const writeAuditLog = require("../utils/audit");

const router = express.Router();

router.use(protect, authorize("admin"));

router.get(
  "/users",
  [query("role").optional().isIn(["patient", "clinician", "admin"])],
  validateRequest,
  asyncHandler(async (req, res) => {
    const filter = req.query.role ? { role: req.query.role } : {};
    const users = await User.find(filter).select("-password").sort({ createdAt: -1 });

    res.json(users);
  })
);

router.post(
  "/clinicians",
  [
    body("name").trim().notEmpty(),
    body("email").isEmail().normalizeEmail(),
    body("password").isLength({ min: 8 }),
    body("specialty").trim().notEmpty(),
    body("licenseNumber").trim().notEmpty(),
    body("qualifications").optional().isArray(),
    body("availability").optional().isArray()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const existingUser = await User.findOne({ email: req.body.email });
    if (existingUser) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    const user = await User.create({
      name: req.body.name,
      email: req.body.email,
      password: req.body.password,
      phone: req.body.phone,
      role: "clinician"
    });

    const profile = await ClinicianProfile.create({
      user: user._id,
      specialty: req.body.specialty,
      licenseNumber: req.body.licenseNumber,
      qualifications: req.body.qualifications || [],
      availability: req.body.availability || []
    });

    await writeAuditLog({
      actor: req.user._id,
      action: "admin.clinician.create",
      resource: "User",
      resourceId: user._id,
      changes: { email: user.email, specialty: profile.specialty },
      ipAddress: req.ip
    });

    res.status(201).json({ user: await User.findById(user._id).select("-password"), profile });
  })
);

router.patch(
  "/users/:id/block",
  [param("id").isMongoId(), body("isBlocked").isBoolean()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isBlocked: req.body.isBlocked },
      { new: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    await writeAuditLog({
      actor: req.user._id,
      action: req.body.isBlocked ? "admin.user.block" : "admin.user.unblock",
      resource: "User",
      resourceId: user._id,
      changes: { isBlocked: req.body.isBlocked },
      ipAddress: req.ip
    });

    res.json(user);
  })
);

router.delete(
  "/users/:id",
  [param("id").isMongoId()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const user = await User.findByIdAndDelete(req.params.id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    await writeAuditLog({
      actor: req.user._id,
      action: "admin.user.delete",
      resource: "User",
      resourceId: user._id,
      changes: { email: user.email, role: user.role },
      ipAddress: req.ip
    });

    res.json({ message: "User removed" });
  })
);

router.get(
  "/reports/appointments",
  [query("from").optional().isISO8601(), query("to").optional().isISO8601()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = req.query.to ? new Date(req.query.to) : new Date();

    const appointmentsPerDay = await Appointment.aggregate([
      { $match: { startTime: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: "%Y-%m-%d", date: "$startTime" } },
            status: "$status"
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id.day": 1 } }
    ]);
    const activePatients = await User.countDocuments({ role: "patient", isBlocked: false });
    const cancellations = await Appointment.countDocuments({
      status: "cancelled",
      startTime: { $gte: from, $lte: to }
    });

    res.json({ from, to, activePatients, cancellations, appointmentsPerDay });
  })
);

router.get(
  "/reports/appointments.csv",
  [query("from").optional().isISO8601(), query("to").optional().isISO8601()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = req.query.to ? new Date(req.query.to) : new Date();
    const appointments = await Appointment.find({ startTime: { $gte: from, $lte: to } })
      .populate("patient", "name email")
      .populate("clinician", "name email")
      .sort({ startTime: 1 });

    const rows = ["id,patient,clinician,startTime,endTime,status,reason"].concat(
      appointments.map((item) =>
        [
          item._id,
          item.patient?.email || "",
          item.clinician?.email || "",
          item.startTime.toISOString(),
          item.endTime.toISOString(),
          item.status,
          `"${String(item.reason).replaceAll('"', '""')}"`
        ].join(",")
      )
    );

    res.header("Content-Type", "text/csv");
    res.attachment("appointments-report.csv");
    res.send(rows.join("\n"));
  })
);

router.get(
  "/audit-logs",
  [query("resource").optional().trim(), query("action").optional().trim()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.resource) filter.resource = req.query.resource;
    if (req.query.action) filter.action = req.query.action;

    const logs = await AuditLog.find(filter).populate("actor", "name email role").sort({ createdAt: -1 }).limit(200);
    res.json(logs);
  })
);

router.get(
  "/metrics",
  asyncHandler(async (req, res) => {
    const [users, appointments, auditLogs] = await Promise.all([
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      Appointment.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      AuditLog.countDocuments()
    ]);

    res.json({ users, appointments, auditLogs });
  })
);

module.exports = router;
