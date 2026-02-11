import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { createJobSchema, signedUrlRequestSchema } from "@shared/schema";
import {
  generateSignedUploadUrl,
  isGCPConfigured,
  uploadFileToGcs,
} from "./lib/gcp";
import { startWorker } from "./worker";
import pino from "pino";
import multer from "multer";

const logger = pino({ level: "info" });

const MAX_ACTIVE_JOBS = parseInt(process.env.MAX_ACTIVE_JOBS_PER_USER || "2", 10);
const MAX_FILE_MB = parseInt(process.env.MAX_FILE_MB || "500", 10);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024 },
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.get("/api/v1/health", (req, res) => {
    res.json({
      status: "ok",
      gcpConfigured: isGCPConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  app.post("/api/v1/uploads/signed-url", async (req, res) => {
    try {
      const parsed = signedUrlRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
      }

      const { filename, contentType, fileSizeBytes } = parsed.data;

      const validTypes = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/flac", "audio/x-m4a", "audio/mp3"];
      if (!validTypes.some(t => contentType.includes(t.split("/")[1]))) {
        return res.status(400).json({ error: "Invalid file type. Supported: mp3, m4a, wav, flac" });
      }

      const maxFileSizeBytes = MAX_FILE_MB * 1024 * 1024;
      if (fileSizeBytes && fileSizeBytes > maxFileSizeBytes) {
        return res.status(400).json({ 
          error: `File too large. Maximum size is ${MAX_FILE_MB} MB.`,
          maxFileMB: MAX_FILE_MB,
        });
      }

      const result = await generateSignedUploadUrl(filename, contentType);
      res.json({
        uploadUrl: result.uploadUrl,
        gcsUri: result.gcsUri,
        headersToSend: result.headers,
        maxFileMB: MAX_FILE_MB,
      });
    } catch (error: any) {
      logger.error({ error: error.message }, "Failed to generate signed URL");
      res.status(500).json({ error: error.message || "Failed to generate upload URL" });
    }
  });

  app.post("/api/v1/uploads/proxy", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file provided" });
      }

      const { originalname, buffer, mimetype } = req.file;
      
      const validExtensions = [".mp3", ".m4a", ".wav", ".flac", ".mp4", ".mpeg"];
      const validMimeTypes = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/flac", "audio/x-m4a", "audio/mp3", "audio/m4a", "audio/aac", "video/mp4", "application/octet-stream"];
      
      const ext = originalname.toLowerCase().slice(originalname.lastIndexOf("."));
      const isValidExt = validExtensions.includes(ext);
      const isValidMime = validMimeTypes.some(t => mimetype.includes(t.split("/")[1]) || mimetype === t);
      
      if (!isValidExt && !isValidMime) {
        logger.warn({ mimetype, ext, originalname }, "Invalid file type rejected");
        return res.status(400).json({ error: "Invalid file type. Supported: mp3, m4a, wav, flac" });
      }

      const contentType = mimetype === "application/octet-stream" ? "audio/mp4" : mimetype;
      const gcsUri = await uploadFileToGcs(buffer, originalname, contentType);
      logger.info({ filename: originalname, size: buffer.length }, "File uploaded via proxy");
      
      res.json({ gcsUri, originalFilename: originalname });
    } catch (error: any) {
      logger.error({ error: error.message }, "Proxy upload failed");
      res.status(500).json({ error: error.message || "Upload failed" });
    }
  });

  app.post("/api/v1/jobs", async (req, res) => {
    try {
      const parsed = createJobSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
      }

      const activeCount = await storage.getActiveJobCount();
      if (activeCount >= MAX_ACTIVE_JOBS) {
        return res.status(429).json({
          error: `Too many active jobs. Maximum ${MAX_ACTIVE_JOBS} concurrent jobs allowed.`,
        });
      }

      const job = await storage.createJob({
        gcsInputUri: parsed.data.gcsUri,
        originalFilename: parsed.data.originalFilename,
        languageCode: parsed.data.languageCode,
        translateTo: parsed.data.translateTo,
        diarizationMinSpeakers: parsed.data.diarizationMinSpeakers,
        diarizationMaxSpeakers: parsed.data.diarizationMaxSpeakers,
        status: "queued",
      });

      logger.info({ jobId: job.id }, "Job created");
      res.status(201).json({ jobId: job.id });
    } catch (error: any) {
      logger.error({ error: error.message }, "Failed to create job");
      res.status(500).json({ error: error.message || "Failed to create job" });
    }
  });

  app.get("/api/v1/jobs", async (req, res) => {
    try {
      const cursor = req.query.cursor as string | undefined;
      const limit = Math.min(parseInt(req.query.limit as string || "50", 10), 100);
      const jobs = await storage.listJobs(limit, cursor);
      
      res.json({
        jobs,
        nextCursor: jobs.length === limit ? jobs[jobs.length - 1]?.id : null,
      });
    } catch (error: any) {
      logger.error({ error: error.message }, "Failed to list jobs");
      res.status(500).json({ error: error.message || "Failed to list jobs" });
    }
  });

  app.get("/api/v1/jobs/:id", async (req, res) => {
    try {
      const job = await storage.getJob(req.params.id);
      if (!job) {
        return res.status(404).json({ error: "Job not found" });
      }
      res.json(job);
    } catch (error: any) {
      logger.error({ error: error.message, jobId: req.params.id }, "Failed to get job");
      res.status(500).json({ error: error.message || "Failed to get job" });
    }
  });

  app.post("/api/v1/jobs/:id/retry", async (req, res) => {
    try {
      const job = await storage.getJob(req.params.id);
      if (!job) {
        return res.status(404).json({ error: "Job not found" });
      }

      if (job.status !== "failed") {
        return res.status(400).json({ error: "Only failed jobs can be retried" });
      }

      const updated = await storage.updateJob(job.id, {
        status: "queued",
        errorMessage: null,
        retryCount: (job.retryCount || 0) + 1,
        nextRetryAt: null,
        lockedAt: null,
        lockedBy: null,
      });

      logger.info({ jobId: job.id }, "Job retry requested");
      res.json({ success: true, job: updated });
    } catch (error: any) {
      logger.error({ error: error.message, jobId: req.params.id }, "Failed to retry job");
      res.status(500).json({ error: error.message || "Failed to retry job" });
    }
  });

  app.get("/api/v1/jobs/:id/download", async (req, res) => {
    try {
      const job = await storage.getJob(req.params.id);
      if (!job) {
        return res.status(404).json({ error: "Job not found" });
      }

      if (job.status !== "done") {
        return res.status(400).json({ error: "Job is not complete" });
      }

      const type = req.query.type as string || "bilingual";
      const format = req.query.format as string || "txt";

      if (format !== "txt") {
        return res.status(400).json({ error: "Only txt format is currently supported" });
      }

      let content = "";
      let filename = "";

      const segments = job.segmentsJson as Array<{
        startMs: number;
        endMs: number;
        speaker?: string;
        text: string;
        translatedText?: string;
      }> || [];

      const formatTime = (ms: number) => {
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        return `${hours.toString().padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
      };

      if (type === "en") {
        filename = `${job.originalFilename || job.id}_english.txt`;
        if (segments.length > 0) {
          content = segments.map(s => 
            `[${formatTime(s.startMs)}]${s.speaker ? ` ${s.speaker}:` : ""} ${s.text}`
          ).join("\n\n");
        } else {
          content = job.transcriptEnText || "";
        }
      } else if (type === "zh") {
        filename = `${job.originalFilename || job.id}_chinese.txt`;
        if (segments.length > 0) {
          content = segments.map(s => 
            `[${formatTime(s.startMs)}]${s.speaker ? ` ${s.speaker}:` : ""} ${s.translatedText || ""}`
          ).join("\n\n");
        } else {
          content = job.transcriptZhText || "";
        }
      } else {
        filename = `${job.originalFilename || job.id}_bilingual.txt`;
        if (segments.length > 0) {
          content = segments.map(s => 
            `[${formatTime(s.startMs)}]${s.speaker ? ` ${s.speaker}:` : ""}\nEN: ${s.text}\nZH: ${s.translatedText || ""}`
          ).join("\n\n---\n\n");
        } else {
          content = `=== ENGLISH ===\n\n${job.transcriptEnText || ""}\n\n=== CHINESE ===\n\n${job.transcriptZhText || ""}`;
        }
      }

      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
      res.send(content);
    } catch (error: any) {
      logger.error({ error: error.message, jobId: req.params.id }, "Failed to download");
      res.status(500).json({ error: error.message || "Failed to download" });
    }
  });

  startWorker();

  return httpServer;
}
