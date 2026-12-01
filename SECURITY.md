# Security Policy — DRISHTI-EO

## Security Controls Implemented

1. **Zero Client-Side Secret Exposure:** `GEMINI_API_KEY` is read strictly on the Node/serverless backend (`src/server/agents.ts`) and never embedded in client bundles, source files, or Git history.
2. **Strict Schema & Payload Enforcement:** Every POST endpoint enforces explicit Zod input validation (`src/server/validation.ts`), rejects unknown paths (`404`), malformed JSON (`400`), and caps payloads at `3 MB` (`413`).
3. **Upload Header Verification:** Uploaded raster UAV imagery (`PNG`, `JPEG`, `WEBP`) undergoes magic-byte validation (`validateUploadedImageMagicBytes`) before model dispatch.
4. **Export Formula Injection Guard:** Spreadsheet exports sanitize `=`, `+`, `-`, `@`, tab, and carriage return prefixes (`sanitizeCsvCell` in `src/core/exports.ts`).
5. **Hardened Response Headers & Rate Limiting:** Both static hosting (`vercel.json`) and API middleware (`src/server/app.ts`) enforce `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and per-client sliding-window rate limits (`HTTP 429`).

## Reporting a Vulnerability

If you discover a security concern in DRISHTI-EO, please open a minimal issue without publishing credentials or exploit payloads in public commit logs.
