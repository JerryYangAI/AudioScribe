import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const jobStatusEnum = [
  "queued",
  "uploading",
  "normalizing",
  "transcribing",
  "transcribed",
  "translating",
  "done",
  "failed"
] as const;

export type JobStatus = typeof jobStatusEnum[number];

export const jobs = pgTable("jobs", {
  id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  status: varchar("status", { length: 20 }).notNull().default("queued"),
  gcsInputUri: text("gcs_input_uri"),
  gcsOutputPrefix: text("gcs_output_prefix"),
  originalFilename: text("original_filename"),
  languageCode: varchar("language_code", { length: 10 }).default("en-US"),
  translateTo: varchar("translate_to", { length: 10 }).default("zh-CN"),
  diarizationMinSpeakers: integer("diarization_min_speakers").default(2),
  diarizationMaxSpeakers: integer("diarization_max_speakers").default(10),
  durationSec: integer("duration_sec"),
  transcriptEnText: text("transcript_en_text"),
  transcriptZhText: text("transcript_zh_text"),
  segmentsJson: jsonb("segments_json"),
  errorMessage: text("error_message"),
  retryCount: integer("retry_count").default(0),
  nextRetryAt: timestamp("next_retry_at"),
  lockedAt: timestamp("locked_at"),
  lockedBy: varchar("locked_by", { length: 100 }),
  finishedAt: timestamp("finished_at"),
  enCharCount: integer("en_char_count"),
  zhCharCount: integer("zh_char_count"),
  audioMinutes: integer("audio_minutes"),
  operationName: text("operation_name"),
  normalizedGcsUri: text("normalized_gcs_uri"),
  normalizationLog: text("normalization_log"),
});

export const insertJobSchema = createInsertSchema(jobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  finishedAt: true,
  lockedAt: true,
  lockedBy: true,
});

export const createJobSchema = z.object({
  gcsUri: z.string().min(1),
  originalFilename: z.string().optional(),
  languageCode: z.string().default("en-US"),
  translateTo: z.string().default("zh-CN"),
  diarizationMinSpeakers: z.number().min(1).max(10).default(2),
  diarizationMaxSpeakers: z.number().min(1).max(10).default(10),
});

export const signedUrlRequestSchema = z.object({
  filename: z.string().min(1),
  contentType: z.string().min(1),
  fileSizeBytes: z.number().optional(),
});

export type InsertJob = z.infer<typeof insertJobSchema>;
export type Job = typeof jobs.$inferSelect;
export type CreateJobInput = z.infer<typeof createJobSchema>;
export type SignedUrlRequest = z.infer<typeof signedUrlRequestSchema>;

export interface TranscriptSegment {
  startMs: number;
  endMs: number;
  speaker?: string;
  text: string;
  translatedText?: string;
}
