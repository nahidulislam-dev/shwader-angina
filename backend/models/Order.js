const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema({
  customer: { type: String, required: true },
  phone: { type: String, required: true },
  address: { type: String, required: true },
  payment: { type: String, required: true },
  items: [
    {
      id: String,
      name: String,
      price: Number,
      qty: Number
    }
  ],
  total: Number,
  status: { type: String, default: "Pending" },

  // ===== Payment Gateway Fields (SSLCommerz) =====
  tran_id: { type: String, unique: true, sparse: true }, // unique transaction id sent to SSLCommerz
  paymentStatus: {
    type: String,
    enum: ["Unpaid", "Paid", "Failed", "Cancelled"],
    default: "Unpaid"
  },
  val_id: String,       // SSLCommerz validation id, saved after successful payment
  card_type: String,
  bank_tran_id: String
}, { timestamps: true });

module.exports = mongoose.model("Order", orderSchema);

