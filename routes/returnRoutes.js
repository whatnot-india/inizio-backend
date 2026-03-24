// routes/returnRoutes.js
import express from "express";
import Order from "../models/Order.js";
import Return from "../models/Return.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

/**
 * 🧾 User creates a return request
 * POST /api/returns
 */
router.post("/", protect, async (req, res) => {
  try {
    const { orderId, items } = req.body;

    if (!orderId || !items?.length) {
      return res.status(400).json({ message: "orderId and items are required" });
    }

    const order = await Order.findById(orderId).populate("items.product");
    if (!order) return res.status(404).json({ message: "Order not found" });

    // ensure the user owns the order
    if (order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized for this order" });
    }

    // must be delivered to request return
if (order.orderStatus !== "Delivered") {
  return res.status(400).json({ message: "Return available only after delivery" });
}

// If deliveredAt missing (older orders), assume delivered today
let deliveredAt = order.deliveredAt ? new Date(order.deliveredAt) : new Date();

// check 7-day return window
const windowEnd = new Date(deliveredAt.getTime() + 7 * 24 * 60 * 60 * 1000);

if (new Date() > windowEnd) {
  return res.status(400).json({ message: "Return period (7 days) has expired" });
}


    // validate items
    for (const item of items) {
      const orderedItem = order.items.find(
        (oi) => oi.product._id.toString() === item.product
      );

      if (!orderedItem) {
        return res.status(400).json({ message: "Product not in order" });
      }

      if (item.quantity < 1 || item.quantity > orderedItem.quantity) {
        return res.status(400).json({ message: "Invalid return quantity" });
      }
    }

    const returnReq = await Return.create({
      user: req.user._id,
      order: order._id,
      items,
      status: "Requested",
      returnWindowEnd: windowEnd,
    });

    res.status(201).json({ message: "Return request submitted", return: returnReq });

  } catch (error) {
    console.error("Create Return Error:", error);
    res.status(500).json({ message: error.message });
  }
});

/**
 * 👤 User - all returns
 * GET /api/returns/my
 */
router.get("/my", protect, async (req, res) => {
  try {
    const returns = await Return.find({ user: req.user._id })
      .populate("order", "totalAmount orderStatus deliveredAt")
      .populate("items.product", "name images");

    const now = new Date();
    returns.forEach((r) => {
      if (r.status === "Requested" && now > r.returnWindowEnd) {
        r.status = "Expired";
      }
    });

    res.json(returns);

  } catch (error) {
    console.error("My Returns Error:", error);
    res.status(500).json({ message: error.message });
  }
});

/**
 * 🛠 Admin - list all returns
 * GET /api/returns
 */
router.get("/", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const returns = await Return.find()
      .populate("user", "name email")
      .populate("order", "totalAmount orderStatus deliveredAt")
      .populate("items.product", "name images");

    res.json(returns);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/**
 * 🏷 Admin updates return status
 * PUT /api/returns/:id/status
 */
router.put("/:id/status", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { status } = req.body;

    if (!["Approved", "Rejected", "Completed"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const returnReq = await Return.findById(req.params.id);
    if (!returnReq) return res.status(404).json({ message: "Return request not found" });

    returnReq.status = status;
    await returnReq.save();

    res.json({ message: "Return status updated", return: returnReq });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
