import { db } from "./db";
import { jobs, type Job, type InsertJob } from "@shared/schema";
import { eq, and, or, lt, isNull, sql, desc } from "drizzle-orm";

export interface IStorage {
  createJob(job: InsertJob): Promise<Job>;
  getJob(id: string): Promise<Job | undefined>;
  listJobs(limit?: number, cursor?: string): Promise<Job[]>;
  updateJob(id: string, updates: Partial<Job>): Promise<Job | undefined>;
  acquireJob(workerId: string): Promise<Job | undefined>;
  releaseJob(id: string): Promise<void>;
  getActiveJobCount(): Promise<number>;
}

export class DatabaseStorage implements IStorage {
  async createJob(jobData: InsertJob): Promise<Job> {
    const [job] = await db.insert(jobs).values(jobData).returning();
    return job;
  }

  async getJob(id: string): Promise<Job | undefined> {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    return job;
  }

  async listJobs(limit = 50, cursor?: string): Promise<Job[]> {
    if (cursor) {
      const cursorJob = await this.getJob(cursor);
      if (cursorJob) {
        return db.select().from(jobs)
          .where(lt(jobs.createdAt, cursorJob.createdAt))
          .orderBy(desc(jobs.createdAt))
          .limit(limit);
      }
    }
    return db.select().from(jobs).orderBy(desc(jobs.createdAt)).limit(limit);
  }

  async updateJob(id: string, updates: Partial<Job>): Promise<Job | undefined> {
    const [job] = await db.update(jobs)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(jobs.id, id))
      .returning();
    return job;
  }

  async acquireJob(workerId: string): Promise<Job | undefined> {
    const now = new Date();
    const lockTimeout = new Date(now.getTime() - 5 * 60 * 1000);
    
    const result = await db.execute(sql`
      UPDATE jobs 
      SET locked_at = ${now}, locked_by = ${workerId}, updated_at = ${now}
      WHERE id = (
        SELECT id FROM jobs 
        WHERE status IN ('queued', 'normalizing', 'transcribing', 'transcribed', 'translating')
          AND (locked_at IS NULL OR locked_at < ${lockTimeout})
          AND (next_retry_at IS NULL OR next_retry_at <= ${now})
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING *
    `);
    
    if (result.rows && result.rows.length > 0) {
      const row = result.rows[0] as Record<string, unknown>;
      return {
        id: row.id as string,
        status: row.status as string,
        gcsInputUri: row.gcs_input_uri as string | null,
        gcsOutputPrefix: row.gcs_output_prefix as string | null,
        originalFilename: row.original_filename as string | null,
        languageCode: row.language_code as string | null,
        translateTo: row.translate_to as string | null,
        diarizationMinSpeakers: row.diarization_min_speakers as number | null,
        diarizationMaxSpeakers: row.diarization_max_speakers as number | null,
        transcriptEnText: row.transcript_en_text as string | null,
        transcriptZhText: row.transcript_zh_text as string | null,
        segmentsJson: row.segments_json as unknown,
        enCharCount: row.en_char_count as number | null,
        zhCharCount: row.zh_char_count as number | null,
        errorMessage: row.error_message as string | null,
        retryCount: row.retry_count as number | null,
        nextRetryAt: row.next_retry_at as Date | null,
        operationName: row.operation_name as string | null,
        normalizedGcsUri: row.normalized_gcs_uri as string | null,
        normalizationLog: row.normalization_log as string | null,
        lockedAt: row.locked_at as Date | null,
        lockedBy: row.locked_by as string | null,
        createdAt: row.created_at as Date,
        updatedAt: row.updated_at as Date,
        finishedAt: row.finished_at as Date | null,
      } as Job;
    }
    return undefined;
  }

  async releaseJob(id: string): Promise<void> {
    await db.update(jobs)
      .set({ lockedAt: null, lockedBy: null, updatedAt: new Date() })
      .where(eq(jobs.id, id));
  }

  async getActiveJobCount(): Promise<number> {
    const activeStatuses = ["queued", "uploading", "normalizing", "transcribing", "transcribed", "translating"];
    const result = await db.execute(sql`
      SELECT COUNT(*) as count FROM jobs 
      WHERE status IN ('queued', 'uploading', 'normalizing', 'transcribing', 'transcribed', 'translating')
    `);
    return parseInt(result.rows[0]?.count as string || "0", 10);
  }
}

export const storage = new DatabaseStorage();
