const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { verifyToken, requireAdmin } = require("../middleware/auth");

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// Register (always as a plain "customer" — admin accounts are created
// separately via the create-admin script, never through this public route)
router.post("/register", async (req, res) => {
  try {
    const { name, phone, email, address, password } = req.body;

    if (!phone || !password) {
      return res.status(400).json({ message: "Phone and password are required" });
    }

    const existing = await User.findOne({ phone });
    if (existing) {
      return res.status(409).json({ message: "An account with this phone number already exists" });
    }

    const user = new User({ name, phone, email, address, password, role: "customer" });
    await user.save();

    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ message: "Registration failed", error: err.message });
  }
});

// Login by phone + password
router.post("/login", async (req, res) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ message: "Phone and password are required" });
    }

    const user = await User.findOne({ phone });
    // Same generic error whether the phone doesn't exist or the password is
    // wrong, so we don't reveal which phone numbers are registered.
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid phone number or password" });
    }

    const token = signToken(user);
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ message: "Login failed", error: err.message });
  }
});

// List customers — admin only (used by the admin panel's Customers tab)
router.get("/", verifyToken, requireAdmin, async (req, res) => {
  try {
    const users = await User.find({ role: "customer" });
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch customers" });
  }
});

module.exports = router;
