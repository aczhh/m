import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { load as loadYaml } from "js-yaml";
import swaggerUi from "swagger-ui-express";
import { pool } from "./config/database.js";

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  console.log(`[REQUEST] ${req.method} ${req.url}`);
  next();
});

// ── Dokumentasi API ─────────────────────────────────────────────────────────
// Path diturunkan dari lokasi file ini (bukan process.cwd()) supaya tetap
// benar saat dev di src/ maupun setelah build di dist/.
const openApiPath = path.resolve(import.meta.dirname, "../openapi.yaml");

try {
  const spec = loadYaml(fs.readFileSync(openApiPath, "utf8")) as Record<
    string,
    unknown
  >;

  app.use("/docs", swaggerUi.serve, swaggerUi.setup(spec));
  app.get("/openapi.yaml", (_req, res) => res.sendFile(openApiPath));
  console.log(`Dokumentasi API: /docs (spec: ${openApiPath})`);
} catch (error) {
  // Dokumentasi tidak boleh menjatuhkan API; cukup beri peringatan.
  console.warn(`Dokumentasi API dilewati, gagal memuat ${openApiPath}:`, error);
}

// Tes apakah server berjalan
app.get("/", (_req, res) => {
  res.json({
    message: "KantekMu API berjalan",
  });
});

// Tes koneksi ke PostgreSQL
app.get("/health/db", async (_req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS server_time");

    res.json({
      message: "Database terhubung",
      serverTime: result.rows[0].server_time,
    });
  } catch (error) {
    console.error("Database error:", error);

    res.status(500).json({
      message: "Gagal terhubung ke database",
    });
  }
});

app.listen(port, "0.0.0.0", () => {
  console.log(`KantekMu API berjalan di port ${port}`);
});
