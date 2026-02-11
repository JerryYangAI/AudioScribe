import { Storage } from "@google-cloud/storage";
import { v2 } from "@google-cloud/speech";
import { TranslationServiceClient } from "@google-cloud/translate";
import fs from "fs";
import pino from "pino";

const logger = pino({ level: "info" });

function initializeGCPCredentials(): void {
  const gcpSaJson = process.env.GCP_SA_JSON;
  if (gcpSaJson) {
    const credPath = "/tmp/gcp-sa.json";
    fs.writeFileSync(credPath, gcpSaJson);
    process.env.GOOGLE_APPLICATION_CREDENTIALS = credPath;
    logger.info("GCP credentials initialized from GCP_SA_JSON");
  } else if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    logger.warn("No GCP credentials found. GCP features will not work.");
  }
}

initializeGCPCredentials();

const projectId = process.env.GCP_PROJECT_ID;
const bucketName = process.env.GCS_BUCKET_NAME;

export const storage = projectId ? new Storage({ projectId }) : null;
export const speechClient = projectId ? new v2.SpeechClient({ projectId }) : null;
export const translationClient = projectId ? new TranslationServiceClient({ projectId }) : null;

export async function generateSignedUploadUrl(
  filename: string,
  contentType: string
): Promise<{ uploadUrl: string; gcsUri: string; headers: Record<string, string> }> {
  if (!storage || !bucketName) {
    throw new Error("GCS not configured. Set GCP_PROJECT_ID, GCS_BUCKET_NAME, and GCP_SA_JSON.");
  }

  const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const objectPath = `uploads/${Date.now()}_${sanitizedFilename}`;
  const bucket = storage.bucket(bucketName);
  const file = bucket.file(objectPath);

  const [url] = await file.getSignedUrl({
    version: "v4",
    action: "write",
    expires: Date.now() + 60 * 60 * 1000,
    contentType,
  });

  return {
    uploadUrl: url,
    gcsUri: `gs://${bucketName}/${objectPath}`,
    headers: {
      "Content-Type": contentType,
    },
  };
}

export async function uploadFileToGcs(
  buffer: Buffer,
  filename: string,
  contentType: string
): Promise<string> {
  if (!storage || !bucketName) {
    throw new Error("GCS not configured. Set GCP_PROJECT_ID, GCS_BUCKET_NAME, and GCP_SA_JSON.");
  }

  const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const objectPath = `uploads/${Date.now()}_${sanitizedFilename}`;
  const bucket = storage.bucket(bucketName);
  const file = bucket.file(objectPath);

  await file.save(buffer, {
    contentType,
    resumable: false,
  });

  logger.info({ objectPath, size: buffer.length }, "File uploaded to GCS");
  return `gs://${bucketName}/${objectPath}`;
}

export async function startBatchRecognition(
  gcsUri: string,
  languageCode: string = "en-US",
  minSpeakers: number = 2,
  maxSpeakers: number = 10,
  enableDiarization: boolean = false
): Promise<string> {
  if (!speechClient || !projectId || !bucketName) {
    throw new Error("Speech-to-Text not configured.");
  }

  const outputUri = gcsUri.replace(/\.[^/.]+$/, "/");
  
  const features: any = {
    enableAutomaticPunctuation: true,
    enableWordTimeOffsets: true,
  };

  if (enableDiarization) {
    features.diarizationConfig = {
      minSpeakerCount: minSpeakers,
      maxSpeakerCount: maxSpeakers,
    };
  }
  
  const request = {
    recognizer: `projects/${projectId}/locations/global/recognizers/_`,
    config: {
      autoDecodingConfig: {},
      languageCodes: [languageCode],
      model: "long",
      features,
    },
    files: [
      {
        uri: gcsUri,
      },
    ],
    recognitionOutputConfig: {
      gcsOutputConfig: {
        uri: outputUri,
      },
    },
  };

  const [operation] = await speechClient.batchRecognize(request);
  
  logger.info({ operationName: operation.name, gcsUri, outputUri, enableDiarization }, "Started batch recognition");
  
  return operation.name || "";
}

export async function checkRecognitionOperation(
  operationName: string
): Promise<{ done: boolean; results?: any; error?: string; outputUri?: string }> {
  if (!speechClient) {
    throw new Error("Speech-to-Text not configured.");
  }

  try {
    const operation = await speechClient.checkBatchRecognizeProgress(operationName);
    
    logger.info({ 
      operationName, 
      done: operation.done, 
      hasError: !!operation.error,
      hasResult: !!operation.result,
      metadata: operation.metadata
    }, "Checking recognition operation status");
    
    if (operation.done) {
      if (operation.error) {
        logger.error({ error: operation.error }, "Recognition operation error");
        return { done: true, error: operation.error.message || "Recognition failed" };
      }
      const result = operation.result as any;
      logger.info({ results: result }, "Recognition operation complete with results");
      
      // Check for per-file errors in the results
      if (result?.results) {
        const fileResults = Object.values(result.results) as any[];
        for (const fileResult of fileResults) {
          if (fileResult?.error) {
            const errorMsg = fileResult.error.message || "Recognition failed for file";
            logger.error({ error: fileResult.error }, "Recognition file error");
            return { done: true, error: errorMsg };
          }
        }
      }
      
      const outputUri = result?.results ? Object.values(result.results)[0] : undefined;
      return { done: true, results: operation.result, outputUri: (outputUri as any)?.uri };
    }
    
    return { done: false };
  } catch (error: any) {
    logger.error({ error: error.message, operationName }, "Error checking recognition operation");
    return { done: false, error: error.message };
  }
}

export async function fetchTranscriptFromGcs(outputPrefix: string): Promise<{
  text: string;
  segments: Array<{ startMs: number; endMs: number; speaker?: string; text: string }>;
}> {
  if (!storage || !bucketName) {
    throw new Error("GCS not configured.");
  }

  const prefix = outputPrefix.replace(`gs://${bucketName}/`, "");
  const bucket = storage.bucket(bucketName);
  const [files] = await bucket.getFiles({ prefix });

  let fullText = "";
  const segments: Array<{ startMs: number; endMs: number; speaker?: string; text: string }> = [];

  logger.info({ prefix, filesCount: files.length, fileNames: files.map(f => f.name) }, "Fetching transcript files from GCS");

  for (const file of files) {
    if (file.name.endsWith(".json")) {
      const [content] = await file.download();
      const data = JSON.parse(content.toString());
      
      logger.info({ fileName: file.name, hasResults: !!data.results, resultCount: data.results?.length || 0 }, "Parsing transcript JSON");
      
      if (data.results) {
        for (const result of data.results) {
          if (result.alternatives && result.alternatives[0]) {
            const alt = result.alternatives[0];
            fullText += alt.transcript + " ";
            
            if (alt.words) {
              let segmentStart = 0;
              let segmentEnd = 0;
              let segmentText = "";
              let currentSpeaker = "";

              for (const word of alt.words) {
                const startMs = parseFloat(word.startOffset?.replace("s", "") || "0") * 1000;
                const endMs = parseFloat(word.endOffset?.replace("s", "") || "0") * 1000;
                const speaker = word.speakerLabel || "";

                if (currentSpeaker !== speaker && segmentText) {
                  segments.push({
                    startMs: segmentStart,
                    endMs: segmentEnd,
                    speaker: currentSpeaker,
                    text: segmentText.trim(),
                  });
                  segmentText = "";
                  segmentStart = startMs;
                }

                if (!segmentText) {
                  segmentStart = startMs;
                }
                segmentEnd = endMs;
                segmentText += word.word + " ";
                currentSpeaker = speaker;
              }

              if (segmentText) {
                segments.push({
                  startMs: segmentStart,
                  endMs: segmentEnd,
                  speaker: currentSpeaker,
                  text: segmentText.trim(),
                });
              }
            }
          }
        }
      }
    }
  }

  return { text: fullText.trim(), segments };
}

const MAX_CHUNK_SIZE = 5000;

function splitTextIntoChunks(text: string): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.!?。！？])\s+/);
  let currentChunk = "";

  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length > MAX_CHUNK_SIZE) {
      if (currentChunk) {
        chunks.push(currentChunk.trim());
      }
      if (sentence.length > MAX_CHUNK_SIZE) {
        const words = sentence.split(/\s+/);
        currentChunk = "";
        for (const word of words) {
          if (currentChunk.length + word.length + 1 > MAX_CHUNK_SIZE) {
            chunks.push(currentChunk.trim());
            currentChunk = word;
          } else {
            currentChunk += (currentChunk ? " " : "") + word;
          }
        }
      } else {
        currentChunk = sentence;
      }
    } else {
      currentChunk += (currentChunk ? " " : "") + sentence;
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

export async function translateText(
  text: string,
  targetLanguage: string = "zh-CN"
): Promise<string> {
  if (!translationClient || !projectId) {
    throw new Error("Translation API not configured.");
  }

  const chunks = splitTextIntoChunks(text);
  const translatedChunks: string[] = [];

  for (const chunk of chunks) {
    const [response] = await translationClient.translateText({
      parent: `projects/${projectId}/locations/global`,
      contents: [chunk],
      mimeType: "text/plain",
      targetLanguageCode: targetLanguage,
    });

    if (response.translations && response.translations[0]) {
      translatedChunks.push(response.translations[0].translatedText || "");
    }
  }

  return translatedChunks.join(" ");
}

export async function translateSegments(
  segments: Array<{ startMs: number; endMs: number; speaker?: string; text: string }>,
  targetLanguage: string = "zh-CN"
): Promise<Array<{ startMs: number; endMs: number; speaker?: string; text: string; translatedText: string }>> {
  const results: Array<{ startMs: number; endMs: number; speaker?: string; text: string; translatedText: string }> = [];

  for (const segment of segments) {
    const translated = await translateText(segment.text, targetLanguage);
    results.push({
      ...segment,
      translatedText: translated,
    });
  }

  return results;
}

export function isGCPConfigured(): boolean {
  return !!(projectId && bucketName && (process.env.GCP_SA_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS));
}

export async function downloadFileFromGcs(gcsUri: string, localPath: string): Promise<void> {
  if (!storage || !bucketName) {
    throw new Error("GCS not configured.");
  }

  const objectPath = gcsUri.replace(`gs://${bucketName}/`, "");
  const bucket = storage.bucket(bucketName);
  const file = bucket.file(objectPath);

  await file.download({ destination: localPath });
  logger.info({ gcsUri, localPath }, "Downloaded file from GCS");
}

export async function uploadLocalFileToGcs(localPath: string, gcsPath: string): Promise<string> {
  if (!storage || !bucketName) {
    throw new Error("GCS not configured.");
  }

  const bucket = storage.bucket(bucketName);
  const file = bucket.file(gcsPath);

  await bucket.upload(localPath, {
    destination: gcsPath,
    contentType: "audio/flac",
  });

  const gcsUri = `gs://${bucketName}/${gcsPath}`;
  logger.info({ localPath, gcsUri }, "Uploaded file to GCS");
  return gcsUri;
}

export function needsNormalization(filename: string): boolean {
  const ext = filename.toLowerCase().split(".").pop() || "";
  const directlySupported = ["wav", "flac"];
  return !directlySupported.includes(ext);
}

export function getBucketName(): string {
  return bucketName || "";
}

export { projectId, bucketName };
