// ============================================================
// upload.ts — Receives profile picture uploads and stores them
// in Cloudflare R2 (the R2_* variables in .env).
//
// We use "multer" in memory mode: the file never touches this
// machine's disk, it is sent straight to the R2 bucket, and we
// return its public URL for the client to store on the user record.
//
// This is a plain Express route (NOT a Feathers service) — which is
// fine: Feathers apps are Express apps, so you can mix both freely.
// ============================================================

import path from 'path'
import multer from 'multer'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import type { Request, Response } from 'express'
import type { Application } from './types.js'
import './env.js'

// Build the R2 client from the .env variables. The bucket's public
// base URL (R2_PUBLIC_URL) is where the browser reads a photo from.
let r2: { client: S3Client; bucket: string; publicUrl: string } | undefined
function r2Client(): { client: S3Client; bucket: string; publicUrl: string } {
  if (!r2) {
    const endpoint = process.env.R2_ENDPOINT
    const bucket = process.env.R2_BUCKET_NAME
    const publicUrl = process.env.R2_PUBLIC_URL?.replace(/\/+$/, '')
    const accessKeyId = process.env.R2_ACCESS_KEY_ID
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
    if (!endpoint || !bucket || !publicUrl || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'Photo storage is not set up: R2_ENDPOINT, R2_BUCKET_NAME, R2_PUBLIC_URL, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY must be in .env',
      )
    }
    r2 = {
      client: new S3Client({
        region: 'auto',
        endpoint,
        credentials: { accessKeyId, secretAccessKey },
      }),
      bucket,
      publicUrl,
    }
  }
  return r2
}

// Build the upload middleware: accept a single file from the "image" field,
// max 2 MB, and only images (checked by MIME type).
const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true)
    else cb(new Error('Only image files are allowed'))
  },
}).single('image')

// Register the route: POST /upload  (multipart form data, field name "image")
export const upload = (app: Application): void => {
  app.use('/upload', (req: Request, res: Response) => {
    // multer runs first; err is set if something went wrong
    uploadMiddleware(req, res, async (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'unknown error'
        return res.status(400).json({ error: `Upload failed: ${message}` })
      }
      if (!req.file) return res.status(400).json({ error: 'No file uploaded (field name: image)' })

      try {
        // Keep only safe image extensions, default to .jpg otherwise.
        const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp']
        const ext = path.extname(req.file.originalname).toLowerCase()
        const safeExt = allowed.includes(ext) ? ext : '.jpg'
        // Unique name so two users can't overwrite each other.
        const key = `avatars/avatar-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`

        const { client, bucket, publicUrl } = r2Client()
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: req.file.buffer,
            ContentType: req.file.mimetype,
            CacheControl: 'public, max-age=31536000, immutable',
          }),
        )
        res.json({ url: `${publicUrl}/${key}` })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'unknown error'
        console.error('R2 upload failed:', message)
        res.status(500).json({ error: `Upload failed: ${message}` })
      }
    })
  })
}
