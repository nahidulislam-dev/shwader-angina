const express = require("express");
const Order = require("../models/Order");
const { verifyToken, requireAdmin } = require("../middleware/auth");
const router = express.Router();

/* ===== Create Order ===== */


router.post("/", async (req, res) => {
  try {
    const { customer, phone, address, items, total, payment } = req.body;

    if (!customer || !phone || !address || !items || items.length === 0) {
      return res.status(400).json({ message: "Invalid order data" });
    }

    // Online payments (bKash/Nagad/Card/Rocket via SSLCommerz) must go through
    // POST /api/payment/init so a gateway session is created before the order
    // is confirmed. This route only handles Cash on Delivery.
    if (payment !== "Cash") {
      return res.status(400).json({
        message: "For online payment, use /api/payment/init instead of /api/orders"
      });
    }

    const order = new Order({
      customer,
      phone,
      address,
      payment,
      items,
      total,
      status: "Pending",
      paymentStatus: "Unpaid" // collected on delivery
    });

    await order.save();
    res.status(201).json(order);

  } catch (err) {
    console.error("Order Save Error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

/* ===== Get All Orders (Admin only — contains customer names/phones/addresses) ===== */
router.get("/", verifyToken, requireAdmin, async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch orders" });
  }
});


module.exports=router;
