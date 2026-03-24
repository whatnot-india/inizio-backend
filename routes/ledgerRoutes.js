import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import Ledger from "../models/Ledger.js";
import User from "../models/User.js";
import { sendEmail } from "../utils/sendEmail.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

/* ---------------------------------------------------------
    MULTER STORAGE FOR LEDGERS (PDF ONLY)
--------------------------------------------------------- */
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = "uploads/ledgers";
    fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  fileFilter(req, file, cb) {
    if (path.extname(file.originalname).toLowerCase() !== ".pdf") {
      return cb(new Error("Only PDF files allowed"));
    }
    cb(null, true);
  },
});

/* ---------------------------------------------------------
    1️⃣ ADMIN — UPLOAD LEDGER PDF WITH EMAIL NOTIFICATION
    POST /api/ledger/upload/:userId
--------------------------------------------------------- */
router.post(
  "/upload/:userId",
  protect,
  authorizeRoles("admin"),
  upload.single("ledger"),
  async (req, res) => {
    try {
      const { userId } = req.params;

      const user = await User.findById(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      if (!req.file)
        return res.status(400).json({ message: "Please upload a PDF" });

      const filePath = `uploads/ledgers/${req.file.filename}`;
      const fileUrl = `/uploads/ledgers/${req.file.filename}`;

      // Save ledger in DB
      const ledger = await Ledger.create({
        user: userId,
        title: req.body.title || "Ledger Statement",
        fileUrl: fileUrl,
        uploadedBy: req.user._id,
      });

      // ---------------------------------------------------------
      //  SEND EMAIL TO CUSTOMER WITH LEDGER PDF ATTACHED
      // ---------------------------------------------------------
      await sendEmail(
        user.email,
        "Your Ledger Statement is Ready 📄",
        `
          <p>Hi ${user.name},</p>

          <p>Your latest ledger statement has been uploaded.</p>

          <p>You can download it using the link below:</p>

          <p><a href="${process.env.BASE_URL}${fileUrl}" target="_blank">Download Ledger PDF</a></p>

          <br/>

          <p>Thank you!</p>
          <p><b>Your Accounts Team</b></p>
        `,
        [
          {
            filename: req.file.originalname || "ledger.pdf",
            path: filePath, // attach actual file
          },
        ]
      );

      res.json({
        message: "Ledger uploaded & email sent successfully",
        ledger,
      });
    } catch (error) {
      console.error("Ledger Upload Error:", error);
      res.status(500).json({ message: error.message });
    }
  }
);

/* ---------------------------------------------------------
    2️⃣ USER — GET OWN LEDGERS
    GET /api/ledger/my
--------------------------------------------------------- */
router.get("/my", protect, async (req, res) => {
  try {
    const ledgers = await Ledger.find({ user: req.user._id }).sort({
      createdAt: -1,
    });

    res.json(ledgers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/* ---------------------------------------------------------
    3️⃣ ADMIN — GET ALL LEDGERS OF A CUSTOMER
    GET /api/ledger/user/:userId
--------------------------------------------------------- */
router.get(
  "/user/:userId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const ledgers = await Ledger.find({ user: req.params.userId })
        .populate("user", "name email")
        .sort({ createdAt: -1 });

      res.json(ledgers);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

// GET ALL LEDGERS (Admin)
router.get(
  "/all",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    const list = await Ledger.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 });

    res.json(list);
  }
);


/* ---------------------------------------------------------
    4️⃣ ADMIN — DELETE LEDGER (also delete file)
    DELETE /api/ledger/:id
--------------------------------------------------------- */
router.delete(
  "/:id",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const ledger = await Ledger.findById(req.params.id);
      if (!ledger)
        return res.status(404).json({ message: "Ledger not found" });

      // delete physical file
      const filePath = ledger.fileUrl.replace("/uploads", "uploads");
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      await ledger.deleteOne();

      res.json({ message: "Ledger deleted successfully" });
    } catch (error) {
      console.error("Ledger Delete Error:", error);
      res.status(500).json({ message: error.message });
    }
  }
);

export default router;
