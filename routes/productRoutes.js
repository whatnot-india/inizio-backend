import express from "express";
import multer from "multer";
import Product from "../models/Product.js";
import XLSX from "xlsx";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import User from "../models/User.js";

const router = express.Router();

// ----------------------- Multer Config -----------------------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/products/"),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname),
});
const upload = multer({ storage });

const excelUpload = multer({ dest: "uploads/excel/" });

const multipleUpload = upload.fields([
  { name: "images", maxCount: 10 },
  { name: "banners", maxCount: 10 },
  { name: "variantImages", maxCount: 50 },
]);

// ---------------------------------------------------------------
//                ⭐  Utility: Get Price Based on Business Type
// ---------------------------------------------------------------
function resolvePrice(product, userType) {
  if (!product) return null;

  let price =
    userType === "L2"
      ? product.l2Price
      : userType === "L3"
      ? product.l3Price
      : product.l1Price; // default L1

  return price ?? product.basePrice;
}

function resolveVariantPrice(variant, userType) {
  return (
    (userType === "L2"
      ? variant.l2Price
      : userType === "L3"
      ? variant.l3Price
      : variant.l1Price) ?? variant.price
  );
}

// ---------------------------------------------------------------
//                ⭐  CREATE PRODUCT (ADMIN ONLY)
// ---------------------------------------------------------------
router.post("/", protect, authorizeRoles("admin"), multipleUpload, async (req, res) => {
  try {
    const {
      name, description, basePrice, offerPrice, category, brand,
      totalQuantity, details, expertNotes, cancellationPolicy, warranty,
      sevenDaysReturn, l1Price, l2Price, l3Price
    } = req.body;

    let { variants, images, banners } = req.body;

    if (!name || !basePrice || !category || !brand)
      return res.status(400).json({ message: "Missing required fields" });

    const productImages =
      req.files?.images?.map((f) => f.path) ||
      (images ? JSON.parse(images) : []);

    if (req.files?.banners) banners = req.files.banners.map((f) => f.path);
    else banners = banners ? JSON.parse(banners) : [];

    variants = variants ? JSON.parse(variants) : [];

    const product = await Product.create({
      name,
      description,
      basePrice,
      offerPrice,
      category,
      brand,
      totalQuantity,
      details,
      expertNotes,
      cancellationPolicy,
      warranty,
      sevenDaysReturn,
      images: productImages,
      banners,
      variants,
      l1Price,
      l2Price,
      l3Price,
    });

    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------------------------------------------------------------
//                ⭐ GET ALL PRODUCTS WITH PRICE FILTERING
// ---------------------------------------------------------------
router.get("/", protect, async (req, res) => {
  try {
    const { brand, category } = req.query;

    const filter = {};
    if (brand) filter.brand = brand;
    if (category) filter.category = category;

    const user = await User.findById(req.user._id);
    const userType = user?.businessType || "L1";

    const products = await Product.find(filter)
      .populate("brand", "name logo")
      .populate("category", "name icon");

    const result = products.map((p) => {
      const productObj = p.toObject();

      productObj.displayPrice = resolvePrice(p, userType);

      // for variants
      productObj.variants = productObj.variants.map((v) => ({
        ...v,
        displayPrice: resolveVariantPrice(v, userType),
      }));

      return productObj;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ---------------------------------------------------------------
//  ⭐ GET PRODUCT BY BRAND
// ---------------------------------------------------------------
router.get("/brand/:brandId", protect, async (req, res) => {
  try {
    const { brandId } = req.params;

    const user = await User.findById(req.user._id);
    const userType = user?.businessType || "L1";

    const products = await Product.find({ brand: brandId })
      .populate("brand", "name logo")
      .populate("category", "name icon");

    const result = products.map((p) => {
      const obj = p.toObject();
      obj.displayPrice = resolvePrice(p, userType);

      obj.variants = obj.variants.map((v) => ({
        ...v,
        displayPrice: resolveVariantPrice(v, userType),
      }));

      return obj;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ---------------------------------------------------------------
//  ⭐ GET PRODUCT BY CATEGORY
// ---------------------------------------------------------------
router.get("/category/:categoryId", protect, async (req, res) => {
  try {
    const { categoryId } = req.params;

    const user = await User.findById(req.user._id);
    const userType = user?.businessType || "L1";

    const products = await Product.find({ category: categoryId })
      .populate("brand", "name logo")
      .populate("category", "name icon");

    const result = products.map((p) => {
      const obj = p.toObject();
      obj.displayPrice = resolvePrice(p, userType);

      obj.variants = obj.variants.map((v) => ({
        ...v,
        displayPrice: resolveVariantPrice(v, userType),
      }));

      return obj;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ---------------------------------------------------------------
//  ⭐ SINGLE PRODUCT WITH PRICE
// ---------------------------------------------------------------
router.get("/:id", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const userType = user?.businessType || "L1";

    let product = await Product.findById(req.params.id)
      .populate("brand", "name")
      .populate("category", "name");

    if (!product) return res.status(404).json({ message: "Product not found" });

    product = product.toObject();

    product.displayPrice = resolvePrice(product, userType);

    product.variants = product.variants.map((v) => ({
      ...v,
      displayPrice: resolveVariantPrice(v, userType),
    }));

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ---------------------------------------------------------------
//  ⭐ UPDATE PRODUCT
// ---------------------------------------------------------------
router.put("/:id", protect, authorizeRoles("admin"), multipleUpload, async (req, res) => {
  try {
    const {
      name, description, basePrice, offerPrice, category, brand,
      totalQuantity, isActive, details, expertNotes, cancellationPolicy,
      warranty, sevenDaysReturn, variants, banners, l1Price, l2Price, l3Price
    } = req.body;

    const updateData = {
      name,
      description,
      basePrice,
      offerPrice,
      category,
      brand,
      totalQuantity,
      isActive,
      details,
      expertNotes,
      cancellationPolicy,
      warranty,
      sevenDaysReturn,
      l1Price,
      l2Price,
      l3Price,
    };

    if (req.files?.images) {
      updateData.images = req.files.images.map((f) => f.path);
    }

    if (req.files?.banners) {
      updateData.banners = req.files.banners.map((f) => f.path);
    } else if (banners) {
      updateData.banners = JSON.parse(banners);
    }

    if (variants) updateData.variants = JSON.parse(variants);

    const product = await Product.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
    });

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ---------------------------------------------------------------
//  ⭐ DELETE PRODUCT
// ---------------------------------------------------------------
router.delete("/:id", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: "Product deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
