import dotenv from "dotenv";
dotenv.config();
import express from "express";
import Order from "../models/Order.js";
import Cart from "../models/Cart.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import crypto from "crypto";
import { sendEmail } from "../utils/sendEmail.js";
const router = express.Router();


const generateICICIPaymentUrl = (orderId, amount) => {
  const baseUrl = process.env.ICICI_BASE_URL;

  const params = new URLSearchParams({
    merchant_id: process.env.ICICI_MERCHANT_ID,
    order_id: orderId.toString(),
    amount: amount.toString(),
    currency: "INR",
    redirect_url: "http://api.inizio.in/payment/callback",
  });

  return `${baseUrl}?${params.toString()}`;
};
/**
 * 🧾 POST /api/orders
 * Place a new order & create Razorpay order if paymentMethod = Razorpay
 */
router.post("/", protect, async (req, res) => {
  try {
    const { items, totalAmount, paymentMethod = "COD", addressId } = req.body;

    if (!items?.length) return res.status(400).json({ message: "No items to order" });
    if (!addressId) return res.status(400).json({ message: "Address required" });

    const order = await Order.create({
      user: req.user._id,
      items,
      totalAmount: Number(totalAmount),
      paymentMethod,
      address: addressId,
    });

    await Cart.findOneAndDelete({ user: req.user._id });

    // ✅ COD
    if (paymentMethod === "COD") {
      order.paymentStatus = "Pending";
      order.remainingAmount = totalAmount;
      await order.save();

      return res.status(201).json({
        message: "Order placed (COD)",
        order,
      });
    }

    // ✅ ONLINE PAYMENT
    if (paymentMethod === "ONLINE") {
      order.paymentStatus = "Pending";
      await order.save();

      const paymentUrl = generateICICIPaymentUrl(order._id, totalAmount);

      return res.status(201).json({
        message: "Redirect to ICICI",
        paymentUrl,
      });
    }

    // ✅ PARTIAL PAYMENT (20%)
    if (paymentMethod === "PARTIAL") {
      const advance = Math.round(totalAmount * 0.2);

      order.paymentStatus = "Pending";
      order.remainingAmount = totalAmount - advance;
      await order.save();

      const paymentUrl = generateICICIPaymentUrl(order._id, advance);

      return res.status(201).json({
        message: "Pay advance",
        paymentUrl,
        advanceAmount: advance,
      });
    }

  } catch (error) {
    console.error("Order Error:", error);
    res.status(500).json({ message: error.message });
  }
});


router.post("/payment/callback", async (req, res) => {
  try {
    const data = req.body;

    console.log("ICICI CALLBACK:", data);

    const { order_id, status, amount, transaction_id } = data;

    const order = await Order.findById(order_id);
    if (!order) return res.status(404).send("Order not found");

    // 🔁 Prevent duplicate update
    if (order.paymentStatus === "Paid") {
      return res.status(200).send("Already updated");
    }

    // 🔐 TODO: Verify checksum from ICICI

    if (status === "SUCCESS") {
      if (order.paymentMethod === "PARTIAL") {
        order.paymentStatus = "Partial Paid";
        order.paidAmount += Number(amount);
      } else {
        order.paymentStatus = "Paid";
        order.paidAmount = order.totalAmount;
      }
    } else {
      order.paymentStatus = "Failed";
    }

    await order.save();

    res.status(200).send("OK");

  } catch (error) {
    console.error("Callback Error:", error);
    res.status(500).send("Error");
  }
});


router.get("/all", protect, authorizeRoles("admin"), async (req, res) => {
  const orders = await Order.find()
    .populate("items.product", "name basePrice images variants") 
    .populate("address")
    .populate("user", "name email")
    .sort({ createdAt: -1 });

  res.json(orders);
});


/**
 * ✅ POST /api/orders/verify
 * Verify Razorpay payment
 */
router.post("/verify", protect, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;

    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(razorpay_order_id + "|" + razorpay_payment_id)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      return res.status(400).json({ message: "Payment verification failed" });
    }

    const order = await Order.findById(orderId);
    order.paymentStatus = "Paid";
    order.paymentMethod = "Razorpay";
    await order.save();

    // ✅ send email after successful payment
    await sendEmail(
      req.user.email,
      "Payment Successful 🎉",
      `<p>Hi ${req.user.name},</p>
      <p>Your payment has been successfully received.</p>
      <p><b>Order ID:</b> ${order._id}</p>
      <p>Thank you for shopping with us!</p>`
    );

    res.json({ message: "Payment verified & order confirmed", order });
  } catch (error) {
    console.error("Payment Verification Error:", error);
    res.status(500).json({ message: error.message });
  }
});

/**
 * ✏️ Update Order Status
 */
router.put("/:id/status", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { orderStatus } = req.body;

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    order.orderStatus = orderStatus;

    // when delivered, set deliveredAt once
    if (orderStatus === "Delivered") {
  order.deliveredAt = new Date();
}

    await order.save();

    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


/**
 * 📦 GET /api/orders/my
 * Get logged-in user's orders
 */
router.get("/my", protect, async (req, res) => {
  try {
   const orders = await Order.find({ user: req.user._id })
  .select("items totalAmount orderStatus deliveredAt paymentMethod paymentStatus address invoiceUrl")
  .populate("items.product", "name basePrice images variants")
  .populate("address")
  .sort({ createdAt: -1 });


    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
