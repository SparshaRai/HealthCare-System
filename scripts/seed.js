require("dotenv").config();

const connectDB = require("../src/config/db");
const Appointment = require("../src/models/Appointment");
const AuditLog = require("../src/models/AuditLog");
const ClinicianProfile = require("../src/models/ClinicianProfile");
const MedicalRecord = require("../src/models/MedicalRecord");
const Prescription = require("../src/models/Prescription");
const User = require("../src/models/User");

const run = async () => {
  await connectDB();

  await Promise.all([
    Appointment.deleteMany({}),
    AuditLog.deleteMany({}),
    ClinicianProfile.deleteMany({}),
    MedicalRecord.deleteMany({}),
    Prescription.deleteMany({}),
    User.deleteMany({})
  ]);

  const admin = await User.create({
    name: "Admin User",
    email: "admin@example.com",
    password: "Password123!",
    role: "admin"
  });

  const clinician = await User.create({
    name: "Dr. Asha Mehta",
    email: "doctor@example.com",
    password: "Password123!",
    role: "clinician",
    phone: "+91-9876543210"
  });

  const patient = await User.create({
    name: "Rahul Sharma",
    email: "patient@example.com",
    password: "Password123!",
    role: "patient",
    phone: "+91-9000000000",
    assignedClinicians: [clinician._id]
  });

  await ClinicianProfile.create({
    user: clinician._id,
    specialty: "General Medicine",
    qualifications: ["MBBS", "MD Internal Medicine"],
    licenseNumber: "MED-2026-001",
    availability: [
      { dayOfWeek: 1, startTime: "09:00", endTime: "13:00", slotMinutes: 30 },
      { dayOfWeek: 3, startTime: "14:00", endTime: "18:00", slotMinutes: 30 },
      { dayOfWeek: 5, startTime: "10:00", endTime: "15:00", slotMinutes: 30 }
    ]
  });

  await MedicalRecord.create({
    patient: patient._id,
    clinician: clinician._id,
    visitNotes: "Routine checkup. Patient reports mild seasonal allergies.",
    diagnoses: ["Allergic rhinitis"],
    medications: ["Cetirizine 10mg"],
    labResults: [{ testName: "CBC", result: "Normal", testedAt: new Date() }]
  });

  await Prescription.create({
    patient: patient._id,
    clinician: clinician._id,
    medicines: [
      {
        name: "Cetirizine",
        dosage: "10mg",
        frequency: "Once daily",
        duration: "5 days",
        notes: "Take after dinner"
      }
    ],
    notes: "Avoid dust exposure where possible."
  });

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrow);
  tomorrowEnd.setMinutes(tomorrowEnd.getMinutes() + 30);

  await Appointment.create({
    patient: patient._id,
    clinician: clinician._id,
    startTime: tomorrow,
    endTime: tomorrowEnd,
    reason: "Follow-up consultation"
  });

  await AuditLog.create({
    actor: admin._id,
    action: "seed.database",
    resource: "System",
    changes: { users: 3 }
  });

  console.log("Seed complete");
  console.log("Admin: admin@example.com / Password123!");
  console.log("Clinician: doctor@example.com / Password123!");
  console.log("Patient: patient@example.com / Password123!");
  process.exit(0);
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
