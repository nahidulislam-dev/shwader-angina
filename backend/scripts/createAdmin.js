// Creates (or promotes an existing) user to an admin account.
//
// Usage:
//   node backend/scripts/createAdmin.js <phone> <password> [name]
//
// Example:
//   node backend/scripts/createAdmin.js 01700000000 MyStrongPass123 "Admin"

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const User = require("../models/User");

async function main() {
  const [, , phone, password, name] = process.argv;

  if (!phone || !password) {
    console.error("Usage: node backend/scripts/createAdmin.js <phone> <password> [name]");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);

  let user = await User.findOne({ phone });

  if (user) {
    user.password = password; // pre-save hook will re-hash it
    user.role = "admin";
    if (name) user.name = name;
    await user.save();
    console.log(`Existing user ${phone} promoted to admin and password updated.`);
  } else {
    user = new User({ phone, password, name: name || "Admin", role: "admin" });
    await user.save();
    console.log(`Admin user ${phone} created.`);
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error("Failed to create admin:", err.message);
  process.exit(1);
});
