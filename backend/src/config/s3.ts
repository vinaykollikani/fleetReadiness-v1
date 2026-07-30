import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

const region = process.env.AWS_REGION || 'us-east-1';
const bucket = process.env.S3_BUCKET || 'fleet-readiness-dev';
// Set S3_ENDPOINT (e.g. http://localhost:9000) to target a local MinIO instance instead of AWS.
const endpoint = process.env.S3_ENDPOINT;

export const PRESIGNED_URL_TTL_SECONDS = 3600;

export const s3Client = new S3Client({
  region,
  ...(endpoint
    ? {
        endpoint,
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'minioadmin',
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'minioadmin',
        },
      }
    : {}),
});

export interface UploadableFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

function publicBaseUrl(): string {
  return process.env.S3_PUBLIC_URL || (endpoint ? `${endpoint}/${bucket}` : `https://${bucket}.s3.${region}.amazonaws.com`);
}

/**
 * Uploads a file and returns its **S3 object key** — not a URL.
 *
 * This used to return a permanent public URL, which was persisted into
 * defects.photo_urls / work_orders.photo_urls and made every photo world-readable
 * forever. Storing the key instead means the bucket can stay private and access is
 * granted per-request through a short-lived presigned URL (see resolvePhotoUrls).
 *
 * The key is org-prefixed (`{entityType}/{organizationId}/…`) so photo access can be
 * checked against the caller's tenant before signing.
 */
export async function uploadPhoto(organizationId: string, entityType: string, file: UploadableFile): Promise<string> {
  const key = `${entityType}/${organizationId}/${randomUUID()}-${file.originalname}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );

  return key;
}

/** Recovers the S3 object key from a legacy full URL, or passes a key through unchanged. */
function extractS3Key(fileUrlOrKey: string): string {
  const prefix = `${publicBaseUrl()}/`;
  return fileUrlOrKey.startsWith(prefix) ? fileUrlOrKey.slice(prefix.length) : fileUrlOrKey;
}

export async function getPresignedDownloadUrl(fileUrlOrKey: string, expiresInSeconds = PRESIGNED_URL_TTL_SECONDS): Promise<string> {
  const command = new GetObjectCommand({ Bucket: bucket, Key: extractS3Key(fileUrlOrKey) });
  return getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
}

/**
 * Migration note: rows created before the private-bucket change stored a full public
 * URL rather than a key. Both formats coexist in the database, so this detects which
 * it has: an `http(s)://` value that isn't one of our own bucket URLs is an external
 * link and is returned as-is; anything else is treated as a key and signed.
 */
export async function getPresignedPhotoUrl(keyOrUrl: string, expiresInSeconds = PRESIGNED_URL_TTL_SECONDS): Promise<string> {
  if (/^https?:\/\//i.test(keyOrUrl) && !keyOrUrl.startsWith(`${publicBaseUrl()}/`)) {
    return keyOrUrl;
  }
  return getPresignedDownloadUrl(keyOrUrl, expiresInSeconds);
}

/**
 * Maps stored photo keys to presigned URLs for a response payload. Keeps the API
 * contract stable — clients still receive an array of URLs, they are just
 * time-limited now. A signing failure degrades to omitting that photo rather than
 * failing the whole request.
 */
export async function resolvePhotoUrls(keysOrUrls: unknown, expiresInSeconds = PRESIGNED_URL_TTL_SECONDS): Promise<string[]> {
  if (!Array.isArray(keysOrUrls) || keysOrUrls.length === 0) {
    return [];
  }

  const results = await Promise.all(
    keysOrUrls
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
      .map(async (value) => {
        try {
          return await getPresignedPhotoUrl(value, expiresInSeconds);
        } catch {
          return null;
        }
      })
  );

  return results.filter((url): url is string => url !== null);
}

/**
 * True when the key belongs to the given organization. Photo keys are
 * `{entityType}/{organizationId}/{uuid}-{filename}`, so the tenant segment is
 * authoritative — this is what stops one tenant signing another tenant's photos.
 */
export function isPhotoKeyOwnedBy(key: string, organizationId: string): boolean {
  const allowedPrefixes = ['defects/', 'work-orders/', 'documents/'];
  if (!allowedPrefixes.some((prefix) => key.startsWith(prefix))) {
    return false;
  }
  // Reject traversal before splitting, so `defects/{org}/../other-org/x` can't pass.
  if (key.includes('..')) {
    return false;
  }
  const segments = key.split('/');
  return segments.length >= 3 && segments[1] === organizationId;
}
