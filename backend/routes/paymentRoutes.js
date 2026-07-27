const express = require("express");
const crypto = require("crypto");
const Order = require("../models/Order");
const { getSslInstance } = require("../config/sslcommerz");

const router = express.Router();

const SERVER_BASE_URL = process.env.SERVER_BASE_URL || "http://localhost:5000";
const FRONTEND_BASE_URL = process.env.FRONTEND_BASE_URL || "http://localhost:5500/fornend";

function generateTranId() {
  return "SA-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex");
}

/* =========================================================
   1) INIT PAYMENT
   Frontend calls this instead of POST /api/orders when the
   customer picks an online payment method. We:
   - validate the cart/order data
   - create the Order in DB as Unpaid/Pending
   - ask SSLCommerz for a hosted payment page URL
   - return that URL so the frontend can redirect the browser
   ========================================================= */
router.post("/init", async (req, res) => {
  try {
    const { customer, phone, address, items, total, payment } = req.body;

    if (!customer || !phone || !address || !items || items.length === 0 || !total) {
      return res.status(400).json({ message: "Invalid order data" });
    }

    const tran_id = generateTranId();

    const order = new Order({
      customer,
      phone,
      address,
      payment: payment || "Online",
      items,
      total,
      status: "Pending",
      paymentStatus: "Unpaid",
      tran_id
    });

    await order.save();

    const sslcz = getSslInstance();

    const data = {
      total_amount: total,
      currency: "BDT",
      tran_id,
      success_url: `${SERVER_BASE_URL}/api/payment/success/${tran_id}`,
      fail_url: `${SERVER_BASE_URL}/api/payment/fail/${tran_id}`,
      cancel_url: `${SERVER_BASE_URL}/api/payment/cancel/${tran_id}`,
      ipn_url: `${SERVER_BASE_URL}/api/payment/ipn`,
      shipping_method: "Courier",
      product_name: items.map(i => i.name).join(", ").slice(0, 250),
      product_category: "Food",
      product_profile: "general",
      cus_name: customer,
      cus_email: "customer@example.com", // no email field in current UI; placeholder required by SSLCommerz
      cus_add1: address,
      cus_city: "Dhaka",
      cus_country: "Bangladesh",
      cus_phone: phone,
      ship_name: customer,
      ship_add1: address,
      ship_city: "Dhaka",
      ship_country: "Bangladesh",
      ship_postcode: "1000"
    };

    const apiResponse = await sslcz.init(data);

    if (!apiResponse || !apiResponse.GatewayPageURL) {
      console.error("SSLCommerz init failed:", apiResponse);
      await Order.deleteOne({ _id: order._id });
      return res.status(502).json({ message: "Could not start payment session" });
    }

    res.json({ url: apiResponse.GatewayPageURL, tran_id });

  } catch (err) {
    console.error("Payment Init Error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

/* =========================================================
   2) SUCCESS callback (SSLCommerz POSTs here after payment)
   We re-validate the transaction server-side with SSLCommerz
   before trusting it, then mark the order Paid and redirect
   the customer's browser to a frontend confirmation page.
   ========================================================= */
router.post("/success/:tran_id", async (req, res) => {
  const { tran_id } = req.params;

  try {
    const order = await Order.findOne({ tran_id });
    if (!order) {
      return res.redirect(`${FRONTEND_BASE_URL}/payment-fail.html?reason=order_not_found`);
    }

    const val_id = req.body.val_id;
    const sslcz = getSslInstance();
    const validation = await sslcz.validate({ val_id });

    const isValid =
      validation &&
      (validation.status === "VALID" || validation.status === "VALIDATED") &&
      String(validation.tran_id) === String(tran_id) &&
      Number(validation.amount) === Number(order.total);

    if (!isValid) {
      order.paymentStatus = "Failed";
      await order.save();
      return res.redirect(`${FRONTEND_BASE_URL}/payment-fail.html?tran_id=${tran_id}`);
    }

    order.paymentStatus = "Paid";
    order.status = "Processing";
    order.val_id = val_id;
    order.card_type = validation.card_type;
    order.bank_tran_id = validation.bank_tran_id;
    await order.save();

    return res.redirect(`${FRONTEND_BASE_URL}/payment-success.html?tran_id=${tran_id}`);

  } catch (err) {
    console.error("Payment Success Handler Error:", err);
    return res.redirect(`${FRONTEND_BASE_URL}/payment-fail.html?reason=server_error`);
  }
});

/* ===== FAIL callback ===== */
router.post("/fail/:tran_id", async (req, res) => {
  const { tran_id } = req.params;
  try {
    await Order.findOneAndUpdate({ tran_id }, { paymentStatus: "Failed" });
  } catch (err) {
    console.error("Payment Fail Handler Error:", err);
  }
  res.redirect(`${FRONTEND_BASE_URL}/payment-fail.html?tran_id=${tran_id}`);
});

/* ===== CANCEL callback ===== */
router.post("/cancel/:tran_id", async (req, res) => {
  const { tran_id } = req.params;
  try {
    await Order.findOneAndUpdate({ tran_id }, { paymentStatus: "Cancelled", status: "Cancelled" });
  } catch (err) {
    console.error("Payment Cancel Handler Error:", err);
  }
  res.redirect(`${FRONTEND_BASE_URL}/payment-fail.html?tran_id=${tran_id}&cancelled=1`);
});

/* =========================================================
   3) IPN (Instant Payment Notification)
   SSLCommerz also calls this server-to-server as a reliable
   backup in case the customer closes the browser before the
   success redirect completes. Always re-validate here too.
   ========================================================= */
router.post("/ipn", async (req, res) => {
  try {
    const { tran_id, val_id, status } = req.body;
    if (!tran_id || !val_id) return res.status(400).end();

    const order = await Order.findOne({ tran_id });
    if (!order) return res.status(404).end();

    if (status === "VALID") {
      const sslcz = getSslInstance();
      const validation = await sslcz.validate({ val_id });

      const isValid =
        validation &&
        (validation.status === "VALID" || validation.status === "VALIDATED") &&
        Number(validation.amount) === Number(order.total);

      if (isValid && order.paymentStatus !== "Paid") {
        order.paymentStatus = "Paid";
        order.status = "Processing";
        order.val_id = val_id;
        await order.save();
      }
    }

    res.status(200).end();
  } catch (err) {
    console.error("IPN Handler Error:", err);
    res.status(500).end();
  }
});

/* ===== Check order/payment status (used by frontend result pages) ===== */
router.get("/status/:tran_id", async (req, res) => {
  try {
    const order = await Order.findOne({ tran_id: req.params.tran_id });
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json({
      tran_id: order.tran_id,
      paymentStatus: order.paymentStatus,
      status: order.status,
      total: order.total
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
