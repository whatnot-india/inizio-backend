import mongoose from "mongoose";

// 🧩 Variant Schema (with images and quantity)
const variantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true }, // e.g., "Red - M"
    images: [{ type: String }],
    quantity: { type: Number, required: true, min: 0 },
    price: { type: Number, min: 0 }, // variant price
    offerPrice: { type: Number, min: 0 }, // ✅ variant offer price
      l1Price: Number,
  l2Price: Number,
  l3Price: Number,
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    description: { type: String },

    basePrice: { type: Number, required: true, min: 0 },
    offerPrice: { type: Number, min: 0 },

    images: [{ type: String }], // main product images
    banners: [{ type: String }], // 🆕 banner images

    details: { type: String }, // 🆕 full product details
    expertNotes: { type: String }, // 🆕 notes from experts
    cancellationPolicy: { type: String }, // 🆕 cancellation rules
    warranty: { type: String }, // 🆕 warranty info
    sevenDaysReturn: { type: String, default: "" },
    l1Price: Number,
l2Price: Number,
l3Price: Number,

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    brand: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Brand",
      required: true,
    },

    totalQuantity: { type: Number, min: 0 },
    variants: [variantSchema],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);


// 🧠 Ensure quantity or variants exist
productSchema.pre("save", function (next) {
  if ((!this.variants || this.variants.length === 0) && this.totalQuantity == null) {
    return next(new Error("Either variants or totalQuantity must be provided."));
  }
  next();
});

export default mongoose.model("Product", productSchema);
