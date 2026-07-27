const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const UserSchema = new mongoose.Schema({
  name: String,
  phone: { type: String, unique: true },
  email: String,
  address: String,
  password: String, // stored as a bcrypt hash, never plaintext
  role: { type: String, enum: ["customer", "admin"], default: "customer" }
});

// Hash the password automatically whenever it's set/changed,
// so every route that creates/updates a user gets this for free.
// Note: this is an async function with no `next` callback — mongoose
// awaits the returned promise and propagates any thrown error itself.
UserSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

UserSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Never send the password hash to the client, even by accident
// (e.g. res.json(user) in some route).
UserSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.password;
    return ret;
  }
});

module.exports = mongoose.model("User", UserSchema);
