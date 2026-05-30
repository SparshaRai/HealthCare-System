const AuditLog = require("../models/AuditLog");

const writeAuditLog = async ({ actor, action, resource, resourceId, changes, ipAddress }) => {
  await AuditLog.create({
    actor,
    action,
    resource,
    resourceId,
    changes,
    ipAddress
  });
};

module.exports = writeAuditLog;
