# Audio Transcription & Translation Service

## Overview
A web application for transcribing long English audio files (60-300+ minutes) and translating them to Chinese. Uses Google Cloud Speech-to-Text v2 for transcription and Google Cloud Translation API for translation.

## Architecture
- **Frontend**: React with TypeScript, Tailwind CSS, shadcn/ui components
- **Backend**: Express.js with TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Background Worker**: In-process polling worker for async job processing

## Key Features
- Direct upload to Google Cloud Storage using signed URLs
- **Multi-format audio support**: MP4, M4A, MP3, WAV, FLAC with automatic FFmpeg normalization
- Asynchronous batch transcription with speaker diarization
- Automatic English to Chinese translation with segment alignment
- Real-time job status tracking
- Download transcripts in English, Chinese, or bilingual format

## Project Structure
```
├── client/src/
│   ├── pages/          # React pages (home, jobs, job-detail)
│   ├── components/ui/  # shadcn/ui components
│   └── lib/            # Utilities and query client
├── server/
│   ├── routes.ts       # API route handlers
│   ├── storage.ts      # Database storage layer
│   ├── worker.ts       # Background job processor
│   └── lib/gcp.ts      # Google Cloud integrations
└── shared/
    └── schema.ts       # Database schema and types
```

## Environment Variables Required
- `DATABASE_URL` - PostgreSQL connection string (auto-provisioned on Replit)
- `GCP_PROJECT_ID` - Google Cloud project ID
- `GCS_BUCKET_NAME` - Google Cloud Storage bucket name
- `GCP_SA_JSON` - Service account JSON (paste as single line string)

## Development Commands
- `npm run dev` - Start development server
- `npm run db:push` - Push database schema changes

## API Endpoints
- `POST /api/v1/uploads/signed-url` - Get signed URL for direct upload
- `POST /api/v1/jobs` - Create a new transcription job
- `GET /api/v1/jobs` - List all jobs
- `GET /api/v1/jobs/:id` - Get job details
- `POST /api/v1/jobs/:id/retry` - Retry a failed job
- `GET /api/v1/jobs/:id/download` - Download transcript

## Job Status Flow
queued → normalizing → transcribing → transcribed → translating → done
                                                                  ↘ failed

Note: Files requiring format conversion (MP4, M4A, MP3) go through 'normalizing' status for FFmpeg conversion to 16kHz mono FLAC. WAV/FLAC files may skip this step.

## Audio Normalization
Files are automatically converted using FFmpeg for optimal Speech-to-Text processing:
- **Supported formats**: MP4 (video), M4A, MP3, WAV, FLAC
- **FFmpeg params**: `-vn -ac 1 -ar 16000 -c:a flac` (mono, 16kHz, FLAC)
- **Storage**: Normalized files stored at `normalized/{jobId}/audio.flac`
- **Transcription output**: Results stored alongside normalized audio

## Recent Changes
- Audio format normalization layer using FFmpeg for MP4/M4A/MP3 files
- Video file support (MP4) with automatic audio extraction
- Initial implementation with Next.js-style architecture on Express
- Google Cloud Speech-to-Text v2 batch recognition
- Google Cloud Translation API v3 with smart chunking
- PostgreSQL-based job queue with atomic locking
- Clean Google-inspired UI with light/dark mode
- Operation name persistence for job recovery after server restarts
- File size validation with configurable MAX_FILE_MB limit

## Configuration Options
- `MAX_FILE_MB` - Maximum file size in MB (default: 500)
- `MAX_ACTIVE_JOBS_PER_USER` - Concurrent job limit (default: 2)
- `WORKER_POLL_INTERVAL_MS` - Worker polling interval (default: 10000)
