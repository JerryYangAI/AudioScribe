import { storage } from "./storage";
import {
  startBatchRecognition,
  checkRecognitionOperation,
  fetchTranscriptFromGcs,
  translateSegments,
  translateText,
  isGCPConfigured,
  downloadFileFromGcs,
  uploadLocalFileToGcs,
  needsNormalization,
  getBucketName,
} from "./lib/gcp";
import type { Job, TranscriptSegment } from "@shared/schema";
import pino from "pino";
import { randomUUID } from "crypto";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";

const logger = pino({ level: "info" });

const POLL_INTERVAL = 10000;
const MAX_RETRIES = 3;
const workerId = `worker-${randomUUID().slice(0, 8)}`;

async function processJob(job: Job): Promise<void> {
  logger.info({ jobId: job.id, status: job.status }, "Processing job");

  try {
    switch (job.status) {
      case "queued":
        await handleQueued(job);
        break;
      case "normalizing":
        await handleNormalizing(job);
        break;
      case "transcribing":
        await handleTranscribing(job);
        break;
      case "transcribed":
        await handleTranscribed(job);
        break;
      case "translating":
        await handleTranslating(job);
        break;
      default:
        logger.warn({ jobId: job.id, status: job.status }, "Unknown status");
    }
  } catch (error: any) {
    logger.error({ jobId: job.id, error: error.message }, "Job processing failed");
    await handleError(job, error);
  }
}

async function handleQueued(job: Job): Promise<void> {
  if (!job.gcsInputUri) {
    throw new Error("No GCS input URI");
  }

  const filename = job.originalFilename || job.gcsInputUri.split("/").pop() || "audio";
  
  if (needsNormalization(filename)) {
    await storage.updateJob(job.id, { status: "normalizing" });
    logger.info({ jobId: job.id, filename }, "File needs normalization, moving to normalizing status");
    return;
  }

  await startTranscription(job, job.gcsInputUri);
}

async function startTranscription(job: Job, audioGcsUri: string): Promise<void> {
  const operationName = await startBatchRecognition(
    audioGcsUri,
    job.languageCode || "en-US",
    job.diarizationMinSpeakers || 2,
    job.diarizationMaxSpeakers || 10
  );
  
  const outputPrefix = audioGcsUri.replace(/\.[^/.]+$/, "/");
  
  await storage.updateJob(job.id, { 
    status: "transcribing",
    gcsOutputPrefix: outputPrefix,
    operationName: operationName,
  });

  logger.info({ jobId: job.id, operationName, audioGcsUri, outputPrefix }, "Started transcription");
}

async function handleNormalizing(job: Job): Promise<void> {
  if (!job.gcsInputUri) {
    throw new Error("No GCS input URI");
  }

  const jobTmpDir = `/tmp/${job.id}`;
  const filename = job.originalFilename || job.gcsInputUri.split("/").pop() || "audio";
  const ext = filename.split(".").pop()?.toLowerCase() || "mp3";
  const inputPath = path.join(jobTmpDir, `input.${ext}`);
  const outputPath = path.join(jobTmpDir, "output.flac");

  try {
    if (!fs.existsSync(jobTmpDir)) {
      fs.mkdirSync(jobTmpDir, { recursive: true });
    }

    logger.info({ jobId: job.id, gcsUri: job.gcsInputUri, inputPath }, "Downloading file from GCS");
    await downloadFileFromGcs(job.gcsInputUri, inputPath);

    logger.info({ jobId: job.id, inputPath, outputPath }, "Starting FFmpeg normalization");
    const ffmpegResult = await runFFmpeg(inputPath, outputPath);

    const normalizedGcsPath = `normalized/${job.id}/audio.flac`;
    const normalizedGcsUri = await uploadLocalFileToGcs(outputPath, normalizedGcsPath);

    await storage.updateJob(job.id, {
      normalizedGcsUri,
      normalizationLog: ffmpegResult.stderr.slice(0, 2000),
    });

    logger.info({ jobId: job.id, normalizedGcsUri }, "Normalization complete");

    await startTranscription(job, normalizedGcsUri);
  } finally {
    if (fs.existsSync(jobTmpDir)) {
      fs.rmSync(jobTmpDir, { recursive: true, force: true });
    }
  }
}

function runFFmpeg(inputPath: string, outputPath: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-i", inputPath,
      "-vn",
      "-ac", "1",
      "-ar", "16000",
      "-c:a", "flac",
      outputPath
    ];

    logger.info({ args }, "Running FFmpeg");

    const proc = spawn("ffmpeg", args);
    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => { stdout += data.toString(); });
    proc.stderr.on("data", (data) => { stderr += data.toString(); });

    proc.on("close", (code) => {
      if (code === 0) {
        logger.info({ outputPath, stderrLength: stderr.length }, "FFmpeg completed successfully");
        resolve({ stdout, stderr });
      } else {
        logger.error({ code, stderr: stderr.slice(-500) }, "FFmpeg failed");
        reject(new Error(`FFmpeg failed with code ${code}: ${stderr.slice(-500)}`));
      }
    });

    proc.on("error", (err) => {
      reject(new Error(`FFmpeg spawn error: ${err.message}`));
    });
  });
}

async function handleTranscribing(job: Job): Promise<void> {
  const operationName = job.operationName;
  
  if (!operationName) {
    logger.warn({ jobId: job.id }, "No operation name found, restarting transcription");
    await storage.updateJob(job.id, { status: "queued" });
    return;
  }

  const result = await checkRecognitionOperation(operationName);

  if (result.error) {
    throw new Error(`Transcription failed: ${result.error}`);
  }

  if (result.done) {
    // Always use the directory prefix, not the specific file URI from Google
    const outputPrefix = job.gcsOutputPrefix;
    if (!outputPrefix) {
      throw new Error("No output prefix found");
    }

    const transcript = await fetchTranscriptFromGcs(outputPrefix);
    
    await storage.updateJob(job.id, {
      status: "transcribed",
      transcriptEnText: transcript.text,
      segmentsJson: transcript.segments,
      enCharCount: transcript.text.length,
      operationName: null,
    });

    logger.info({ jobId: job.id, charCount: transcript.text.length }, "Transcription complete");
  } else {
    logger.info({ jobId: job.id }, "Transcription still in progress");
  }
}

async function handleTranscribed(job: Job): Promise<void> {
  await storage.updateJob(job.id, { status: "translating" });

  const segments = job.segmentsJson as TranscriptSegment[] || [];
  
  let translatedSegments: TranscriptSegment[] = [];
  let translatedText = "";

  if (segments.length > 0) {
    translatedSegments = await translateSegments(segments, job.translateTo || "zh-CN");
    translatedText = translatedSegments.map(s => s.translatedText).join(" ");
  } else if (job.transcriptEnText) {
    translatedText = await translateText(job.transcriptEnText, job.translateTo || "zh-CN");
  }

  await storage.updateJob(job.id, {
    status: "done",
    transcriptZhText: translatedText,
    segmentsJson: translatedSegments.length > 0 ? translatedSegments : job.segmentsJson,
    zhCharCount: translatedText.length,
    finishedAt: new Date(),
  });

  logger.info({ jobId: job.id }, "Translation complete, job done");
}

async function handleTranslating(job: Job): Promise<void> {
  await handleTranscribed(job);
}

async function handleError(job: Job, error: Error): Promise<void> {
  const retryCount = (job.retryCount || 0) + 1;
  
  if (retryCount < MAX_RETRIES) {
    const backoffMs = Math.pow(2, retryCount) * 30000;
    const nextRetryAt = new Date(Date.now() + backoffMs);
    
    await storage.updateJob(job.id, {
      status: "queued",
      errorMessage: error.message,
      retryCount,
      nextRetryAt,
      lockedAt: null,
      lockedBy: null,
    });

    logger.info({ jobId: job.id, retryCount, nextRetryAt }, "Job scheduled for retry");
  } else {
    await storage.updateJob(job.id, {
      status: "failed",
      errorMessage: error.message,
      retryCount,
      finishedAt: new Date(),
      lockedAt: null,
      lockedBy: null,
    });

    logger.error({ jobId: job.id, retryCount }, "Job failed permanently");
  }
}

async function workerLoop(): Promise<void> {
  if (!isGCPConfigured()) {
    logger.warn("GCP not configured, worker paused");
    return;
  }

  try {
    const job = await storage.acquireJob(workerId);
    
    if (job) {
      await processJob(job);
      await storage.releaseJob(job.id);
    }
  } catch (error: any) {
    logger.error({ error: error.message }, "Worker loop error");
  }
}

export function startWorker(): void {
  logger.info({ workerId, pollInterval: POLL_INTERVAL }, "Starting background worker");
  
  setInterval(workerLoop, POLL_INTERVAL);
  
  setTimeout(workerLoop, 1000);
}
