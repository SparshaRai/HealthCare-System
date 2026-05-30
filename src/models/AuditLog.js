const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    action: { type: String, required: true, index: true },
    resource: { type: String, required: true, index: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, index: true },
    changes: mongoose.Schema.Types.Mixed,
    ipAddress: String
  },
  { timestamps: true }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
