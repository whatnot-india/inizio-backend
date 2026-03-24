import mongoose from "mongoose";

const cartItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
        // ✅ VARIANT SNAPSHOT
    variant: {
      _id: { type: mongoose.Schema.Types.ObjectId },
      name: String,
      images: [String],
      price: Number,
      offerPrice: Number,
      l1Price: Number,
      l2Price: Number,
      l3Price: Number,
    },

    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true, // one cart per user
    },
    items: [cartItemSchema],
  },
  { timestamps: true }
);

export default mongoose.model("Cart", cartSchema);
