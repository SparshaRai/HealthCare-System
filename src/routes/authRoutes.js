const express = require("express");
const { body } = require("express-validator");
const User = require("../models/User");
const ClinicianProfile = require("../models/ClinicianProfile");
const { protect } = require("../middleware/authMiddleware");
const validateRequest = require("../middleware/validateRequest");
const asyncHandler = require("../utils/asyncHandler");
const signToken = require("../utils/token");

const router = express.Router();

router.post(
  "/register",
  [
    body("name").trim().notEmpty(),
    body("email").isEmail().normalizeEmail(),
    body("password").isLength({ min: 8 }),
    body("role").optional().isIn(["patient", "clinician", "admin"]),
    body("clinicianProfile.specialty").if(body("role").equals("clinician")).notEmpty(),
    body("clinicianProfile.licenseNumber").if(body("role").equals("clinician")).notEmpty()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { clinicianProfile, ...payload } = req.body;
    const existingUser = await User.findOne({ email: payload.email });

    if (existingUser) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    const user = await User.create(payload);

    if (user.role === "clinician") {
      await ClinicianProfile.create({
        user: user._id,
        specialty: clinicianProfile.specialty,
        licenseNumber: clinicianProfile.licenseNumber,
        qualifications: clinicianProfile.qualifications || [],
        availability: clinicianProfile.availability || []
      });
    }

    const safeUser = await User.findById(user._id).select("-password");
    res.status(201).json({ token: signToken(user), user: safeUser });
  })
);

router.post(
  "/login",
  [body("email").isEmail().normalizeEmail(), body("password").notEmpty()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select("+password");

    if (!user || !(await user.comparePassword(req.body.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "User account is blocked" });
    }

    const safeUser = await User.findById(user._id).select("-password");
    res.json({ token: signToken(user), user: safeUser });
  })
);

router.get("/me", protect, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
