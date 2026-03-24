import express from "express";
import crypto from "crypto";
import Order from "../models/Order.js";

const router = express.Router();

/**
 * ✅ TEST ROUTE (VERY IMPORTANT)
 * Open in browser to check if callback URL is working
 */
router.get("/callback", (req, res) => {
  res.status(200).send("✅ ICICI Callback URL is working");
});

/**
 * 🔐 VERIFY ICICI CHECKSUM (EDIT BASED ON ICICI DOC)
 */
const verifyChecksum = (data, receivedChecksum) => {
  const secret = process.env.ICICI_SECRET_KEY;

  const payload = `${data.order_id}|${data.amount}|${data.status}`;

  const generated = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  return generated === receivedChecksum;
};

/**
 * ✅ ICICI CALLBACK (REAL PAYMENT HANDLER)
 * URL: http://api.inizio.in/payment/callback
 */
router.post("/callback", async (req, res) => {
  try {
    const data = req.body;

    console.log("📥 ICICI CALLBACK DATA:", data);

    const {
      order_id,
      status,
      amount,
      transaction_id,
      checksum
    } = data;

    if (!order_id) {
      return res.status(400).send("Invalid data");
    }

    const order = await Order.findById(order_id);

    if (!order) {
      return res.status(404).send("Order not found");
    }

    // 🔐 VERIFY CHECKSUM (if provided)
    if (checksum && !verifyChecksum(data, checksum)) {
      console.log("❌ Invalid checksum");
      return res.status(400).send("Invalid signature");
    }

    // 🔁 Prevent duplicate updates
    if (order.paymentStatus === "Paid") {
      return res.status(200).send("Already processed");
    }

    // ✅ HANDLE SUCCESS
    if (status === "SUCCESS") {

      if (order.paymentMethod === "PARTIAL") {
        order.paymentStatus = "Partial Paid";
        order.paidAmount += Number(amount);
      } else {
        order.paymentStatus = "Paid";
        order.paidAmount = order.totalAmount;
      }

      order.transactionId = transaction_id;

    } else {
      order.paymentStatus = "Failed";
    }

    await order.save();

    console.log("✅ Order updated:", order._id);

    return res.status(200).send("OK");

  } catch (error) {
    console.error("❌ ICICI CALLBACK ERROR:", error);
    return res.status(500).send("Server error");
  }
});

export default router;