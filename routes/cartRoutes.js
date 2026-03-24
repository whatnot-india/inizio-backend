import express from "express";
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

/**
 * 🛒 POST /api/cart/add
 * Add product to user’s cart
 */
router.post("/add", protect, async (req, res) => {
  try {
    const { productId, quantity, variantId } = req.body;

    if (!productId || !quantity) {
      return res.status(400).json({ message: "Product ID and quantity required" });
    }

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: "Product not found" });

    let variantSnapshot = null;

    if (variantId) {
      const variant = product.variants.id(variantId);
      if (!variant) {
        return res.status(400).json({ message: "Variant not found" });
      }

      variantSnapshot = {
        _id: variant._id,
        name: variant.name,
        images: variant.images,
        price: variant.price,
        offerPrice: variant.offerPrice,
        l1Price: variant.l1Price,
        l2Price: variant.l2Price,
        l3Price: variant.l3Price,
      };
    }

    let cart = await Cart.findOne({ user: req.user._id });

    if (!cart) {
      cart = await Cart.create({
        user: req.user._id,
        items: [{ product: productId, variant: variantSnapshot, quantity }],
      });
    } else {
      const itemIndex = cart.items.findIndex(
        (item) =>
          item.product.toString() === productId &&
          (variantId
            ? item.variant?._id?.toString() === variantId
            : !item.variant)
      );

      if (itemIndex > -1) {
        cart.items[itemIndex].quantity += quantity;
      } else {
        cart.items.push({
          product: productId,
          variant: variantSnapshot,
          quantity,
        });
      }

      await cart.save();
    }

    const populatedCart = await Cart.findById(cart._id).populate(
      "items.product",
      "name basePrice offerPrice images"
    );

    res.json(populatedCart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


/**
 * 🧾 GET /api/cart
 * Get current user’s cart
 */
router.get("/", protect, async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id })
      .populate("items.product", "name basePrice offerPrice images");

    if (!cart) return res.json({ items: [] });
    res.json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/**
 * ❌ DELETE /api/cart/:productId
 */
router.delete("/:productId", protect, async (req, res) => {
  try {
    const { productId } = req.params;
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: "Cart not found" });

    cart.items = cart.items.filter(
      (item) => item.product.toString() !== productId
    );
    await cart.save();

    res.json({ message: "Item removed from cart" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put("/update", protect, async (req, res) => {
  try {
    const { productId, quantity } = req.body;

    if (!productId || !quantity)
      return res.status(400).json({ message: "Product ID and quantity required" });

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: "Cart not found" });

    const itemIndex = cart.items.findIndex(
      (i) => i.product.toString() === productId
    );

    if (itemIndex > -1) {
      cart.items[itemIndex].quantity = quantity; // 👈 set exact qty
      await cart.save();
    } else {
      cart.items.push({ product: productId, quantity });
      await cart.save();
    }

    const updated = await Cart.findById(cart._id)
      .populate("items.product", "name basePrice offerPrice images");

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


/**
 * 🧹 Clear entire cart
 */
router.delete("/", protect, async (req, res) => {
  try {
    await Cart.findOneAndDelete({ user: req.user._id });
    res.json({ message: "Cart cleared" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
