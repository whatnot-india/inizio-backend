// models/Order.js
import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: [orderItemSchema],
    totalAmount: { type: Number, required: true },
paymentMethod: {
  type: String,
  enum: ["COD", "ONLINE", "PARTIAL"],
  default: "COD",
},
paymentStatus: {
  type: String,
  enum: ["Pending", "Partial Paid", "Paid", "Failed"],
  default: "Pending",
},
transactionId: { type: String },
paidAmount: { type: Number, default: 0 },
remainingAmount: { type: Number, default: 0 },
    orderStatus: {
      type: String,
      enum: ["Processing", "Shipped", "Delivered", "Cancelled"],
      default: "Processing",
    },
    address: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Address",
      required: true,
    },
    invoiceUrl: { type: String }, // ✅ new field for invoice
    deliveredAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export default mongoose.model("Order", orderSchema);
