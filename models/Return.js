// models/Return.js
import mongoose from "mongoose";

const returnItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    quantity: { type: Number, required: true, min: 1 },
    reason: {
      type: String,
      required: true, // "Damaged", "Defective", etc.
    },
    note: { type: String }, // extra description
  },
  { _id: false }
);

const returnSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },

    items: [returnItemSchema], // can return multiple items

    status: {
      type: String,
      enum: ["Requested", "Approved", "Rejected", "Completed", "Expired"],
      default: "Requested",
    },

    returnWindowEnd: { type: Date, required: true }, // 7 days after delivery
  },
  { timestamps: true }
);

export default mongoose.model("Return", returnSchema);
