import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { pool, initDb } from "./db.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 4000);
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, "..", "uploads");
const DB_RETRY_INTERVAL_MS = Number(process.env.DB_RETRY_INTERVAL_MS || 5000);
let isDbConnected = false;

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }
});

app.use(cors({ origin: FRONTEND_URL }));
app.use("/uploads", express.static(uploadsDir));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  return res.json({
    status: "ok",
    dbConnected: isDbConnected
  });
});

app.get("/api/images", async (_req, res) => {
  if (!isDbConnected) {
    return res
      .status(503)
      .json({ message: "Database is unavailable. Please try again shortly." });
  }

  try {
    const { rows } = await pool.query(
      "SELECT id, original_name, file_url, created_at FROM images ORDER BY created_at DESC"
    );
    res.json(rows);
  } catch (error) {
    console.error("Error fetching images:", error);
    res.status(500).json({ message: "Failed to fetch images." });
  }
});

app.post("/api/images", upload.single("image"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "Image file is required." });
  }
  if (!isDbConnected) {
    return res
      .status(503)
      .json({ message: "Database is unavailable. Please try again shortly." });
  }

  try {
    const fileUrl = `${process.env.BACKEND_PUBLIC_URL || `http://localhost:${PORT}`}/uploads/${req.file.filename}`;

    const { rows } = await pool.query(
      `INSERT INTO images (original_name, file_name, file_url)
       VALUES ($1, $2, $3)
       RETURNING id, original_name, file_url, created_at`,
      [req.file.originalname, req.file.filename, fileUrl]
    );

    return res.status(201).json(rows[0]);
  } catch (error) {
    console.error("Error saving image:", error);
    return res.status(500).json({ message: "Failed to upload image." });
  }
});

async function ensureDatabaseConnection() {
  try {
    await initDb();
    if (!isDbConnected) {
      console.log("Database connected.");
    }
    isDbConnected = true;
  } catch (error) {
    isDbConnected = false;
    console.error("Database connection failed. Retrying...", error.message);
  }
}

async function startServer() {
  app.listen(PORT, () => {
    console.log(`Backend running on http://localhost:${PORT}`);
  });

  await ensureDatabaseConnection();
  setInterval(ensureDatabaseConnection, DB_RETRY_INTERVAL_MS);
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
