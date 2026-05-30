const express = require("express");
const { body } = require("express-validator");
const { protect } = require("../middleware/authMiddleware");
const validateRequest = require("../middleware/validateRequest");
const asyncHandler = require("../utils/asyncHandler");
const User = require("../models/User");

const router = express.Router();

router.get("/me", protect, (req, res) => {
  res.json(req.user);
});

router.patch(
  "/me",
  protect,
  [
    body("name").optional().trim().notEmpty(),
    body("phone").optional().trim(),
    body("dateOfBirth").optional().isISO8601(),
    body("gender").optional().isIn(["female", "male", "other", "prefer_not_to_say"]),
    body("address").optional().trim()
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const allowed = ["name", "phone", "dateOfBirth", "gender", "address"];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true }).select("-password");

    res.json(user);
  })
);

module.exports = router;
