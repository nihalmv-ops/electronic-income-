import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import multer from 'multer';
import { AppError } from './AppError';

export const RECEIPTS_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'expense-receipts');
export const MAX_RECEIPT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const GRIDFS_BUCKET_NAME = 'expense_receipts';

export type AllowedReceiptMime = 'image/jpeg' | 'image/png' | 'application/pdf';

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.pdf']);
const ALLOWED_MIME_TYPES = new Set<AllowedReceiptMime>([
  'image/jpeg',
  'image/png',
  'application/pdf',
]);

export const receiptUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RECEIPT_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype as AllowedReceiptMime;
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
      cb(new AppError('Only JPG, PNG, and PDF receipt files are allowed', 400));
      return;
    }
    cb(null, true);
  },
});

function detectMagicMime(buffer: Buffer): AllowedReceiptMime | null {
  if (buffer.length < 8) {
    return null;
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  return null;
}

const MIME_TO_EXT: Record<AllowedReceiptMime, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'application/pdf': '.pdf',
};

function getGridFsBucket() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return null;
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: GRIDFS_BUCKET_NAME,
  });
}

export async function validateAndSaveReceiptFile(file: Express.Multer.File): Promise<{
  fileName: string;
  originalName: string;
  mimeType: AllowedReceiptMime;
  sizeBytes: number;
  uploadedAt: Date;
  storageBackend: 'gridfs' | 'local';
  storageKey?: string;
}> {
  const detectedMime = detectMagicMime(file.buffer);
  if (!detectedMime || detectedMime !== file.mimetype) {
    throw new AppError(
      'Uploaded file signature does not match an authentic JPG, PNG, or PDF document',
      400
    );
  }

  const safeFileName = `${crypto.randomUUID()}${MIME_TO_EXT[detectedMime]}`;
  const cleanOriginalName = path.basename(file.originalname).slice(0, 180);
  const bucket = getGridFsBucket();

  if (bucket) {
    const uploadStream = bucket.openUploadStream(safeFileName, {
      metadata: {
        originalName: cleanOriginalName,
        mimeType: detectedMime,
      },
    });

    await new Promise<void>((resolve, reject) => {
      uploadStream.on('finish', () => resolve());
      uploadStream.on('error', (err) => reject(err));
      uploadStream.end(file.buffer);
    });

    return {
      fileName: safeFileName,
      originalName: cleanOriginalName,
      mimeType: detectedMime,
      sizeBytes: file.size,
      uploadedAt: new Date(),
      storageBackend: 'gridfs',
      storageKey: uploadStream.id.toString(),
    };
  }

  await fs.mkdir(RECEIPTS_UPLOAD_DIR, { recursive: true });
  const destinationPath = path.join(RECEIPTS_UPLOAD_DIR, safeFileName);
  await fs.writeFile(destinationPath, file.buffer);

  return {
    fileName: safeFileName,
    originalName: cleanOriginalName,
    mimeType: detectedMime,
    sizeBytes: file.size,
    uploadedAt: new Date(),
    storageBackend: 'local',
  };
}

export async function resolveReceiptFilePath(storedFileName: string): Promise<string> {
  const safeName = path.basename(storedFileName);
  const fullPath = path.resolve(RECEIPTS_UPLOAD_DIR, safeName);
  if (!fullPath.startsWith(RECEIPTS_UPLOAD_DIR)) {
    throw new AppError('Invalid receipt file path', 400);
  }

  try {
    await fs.access(fullPath);
  } catch {
    throw new AppError('Receipt file is missing from storage', 404);
  }

  return fullPath;
}

export async function readReceiptBuffer(attachment: {
  fileName: string;
  storageBackend?: 'gridfs' | 'local';
  storageKey?: string;
}): Promise<Buffer> {
  const bucket = getGridFsBucket();

  if (bucket && attachment.storageBackend !== 'local') {
    const downloadFromStream = (stream: NodeJS.ReadableStream) =>
      new Promise<Buffer>((resolve, reject) => {
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) => chunks.push(chunk));
        stream.on('end', () => resolve(Buffer.concat(chunks)));
        stream.on('error', (err) => reject(err));
      });

    try {
      if (attachment.storageKey && mongoose.Types.ObjectId.isValid(attachment.storageKey)) {
        return await downloadFromStream(
          bucket.openDownloadStream(new mongoose.Types.ObjectId(attachment.storageKey))
        );
      }
      const files = await bucket.find({ filename: attachment.fileName }).limit(1).toArray();
      if (files.length > 0) {
        return await downloadFromStream(bucket.openDownloadStream(files[0]._id));
      }
    } catch {
      // Fall through to legacy local disk check if GridFS entry does not exist
    }
  }

  const filePath = await resolveReceiptFilePath(attachment.fileName);
  return fs.readFile(filePath);
}

export async function deleteReceiptFileIfExists(
  stored?:
    | string
    | {
        fileName?: string;
        storageBackend?: 'gridfs' | 'local';
        storageKey?: string;
      }
): Promise<void> {
  if (!stored) return;
  const fileName = typeof stored === 'string' ? stored : stored.fileName;
  const storageKey = typeof stored === 'string' ? undefined : stored.storageKey;

  const bucket = getGridFsBucket();
  if (bucket) {
    try {
      if (storageKey && mongoose.Types.ObjectId.isValid(storageKey)) {
        await bucket.delete(new mongoose.Types.ObjectId(storageKey));
      } else if (fileName) {
        const files = await bucket.find({ filename: fileName }).toArray();
        for (const f of files) {
          await bucket.delete(f._id);
        }
      }
    } catch {
      // Ignore missing GridFS entries
    }
  }

  if (!fileName) return;
  const safeName = path.basename(fileName);
  const fullPath = path.resolve(RECEIPTS_UPLOAD_DIR, safeName);
  if (!fullPath.startsWith(RECEIPTS_UPLOAD_DIR)) {
    return;
  }
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore if already deleted
  }
}
