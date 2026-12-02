import { supabase } from '@/integrations/supabase/client';

export const MEMORY_MEDIA_BUCKET = 'memory-media';
export const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024;
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;
export const MAX_MEDIA_PER_MEMORY = 8;
const SIGNED_URL_SECONDS = 5 * 60;
const SIGNED_URL_REFRESH_MS = 4 * 60 * 1000;

const MEDIA_TYPES: Record<string, { extension: string; kind: 'image' | 'video'; maxSize: number }> = {
  'image/jpeg': { extension: 'jpg', kind: 'image', maxSize: MAX_IMAGE_SIZE_BYTES },
  'image/png': { extension: 'png', kind: 'image', maxSize: MAX_IMAGE_SIZE_BYTES },
  'image/webp': { extension: 'webp', kind: 'image', maxSize: MAX_IMAGE_SIZE_BYTES },
  'image/gif': { extension: 'gif', kind: 'image', maxSize: MAX_IMAGE_SIZE_BYTES },
  'video/mp4': { extension: 'mp4', kind: 'video', maxSize: MAX_VIDEO_SIZE_BYTES },
  'video/webm': { extension: 'webm', kind: 'video', maxSize: MAX_VIDEO_SIZE_BYTES },
};

interface CachedSignedUrl {
  url: string;
  refreshAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();
const signedUrlRequests = new Map<string, Promise<string>>();

export interface MediaValidation {
  valid: boolean;
  error?: string;
  kind?: 'image' | 'video';
}

export function validateMediaFile(file: File): MediaValidation {
  const mediaType = MEDIA_TYPES[file.type];
  if (!mediaType) {
    return { valid: false, error: 'Choose a JPEG, PNG, WebP, GIF, MP4, or WebM file.' };
  }

  const extension = file.name.split('.').pop()?.toLowerCase();
  const allowedExtensions = mediaType.extension === 'jpg' ? ['jpg', 'jpeg'] : [mediaType.extension];
  if (!extension || !allowedExtensions.includes(extension)) {
    return { valid: false, error: 'The file extension does not match its media format.' };
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected file is empty.' };
  }

  if (file.size > mediaType.maxSize) {
    const limit = mediaType.kind === 'image' ? '20 MB' : '50 MB';
    return { valid: false, error: `${file.name} exceeds the ${limit} limit.` };
  }

  return { valid: true, kind: mediaType.kind };
}

function readFilePrefix(file: File, length: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(new Uint8Array(reader.result));
      else reject(new Error('Could not inspect the selected media file.'));
    };
    reader.onerror = () => reject(reader.error || new Error('Could not inspect the selected media file.'));
    reader.readAsArrayBuffer(file.slice(0, length));
  });
}

export async function validateMediaContent(file: File): Promise<MediaValidation> {
  const validation = validateMediaFile(file);
  if (!validation.valid) return validation;

  const bytes = await readFilePrefix(file, 12);
  const startsWith = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);
  let validSignature = false;

  switch (file.type) {
    case 'image/jpeg':
      validSignature = startsWith(0xff, 0xd8, 0xff);
      break;
    case 'image/png':
      validSignature = startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
      break;
    case 'image/webp':
      validSignature = startsWith(0x52, 0x49, 0x46, 0x46)
        && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
      break;
    case 'image/gif':
      validSignature = startsWith(0x47, 0x49, 0x46, 0x38);
      break;
    case 'video/mp4':
      validSignature = bytes[4] === 0x66 && bytes[5] === 0x74
        && bytes[6] === 0x79 && bytes[7] === 0x70;
      break;
    case 'video/webm':
      validSignature = startsWith(0x1a, 0x45, 0xdf, 0xa3);
      break;
  }

  return validSignature
    ? validation
    : { valid: false, error: `${file.name} does not contain valid ${file.type} data.` };
}

export function isPersistentMediaPath(path: string | null | undefined): path is string {
  if (!path || path.startsWith('blob:') || path.includes('://')) return false;
  const parts = path.split('/');
  return parts.length === 3 && parts.every((part) => part.length > 0 && part !== '.' && part !== '..');
}

export function isVideoMediaPath(path: string): boolean {
  return /\.(mp4|webm)$/i.test(path);
}

export async function uploadMemoryMedia(
  userId: string,
  memoryId: string,
  file: File,
): Promise<string> {
  const validation = await validateMediaContent(file);
  if (!validation.valid) throw new Error(validation.error || 'Invalid media file.');

  const fileId = crypto.randomUUID();
  const extension = MEDIA_TYPES[file.type].extension;
  const objectPath = `${userId}/${memoryId}/${fileId}.${extension}`;
  const { error } = await supabase.storage.from(MEMORY_MEDIA_BUCKET).upload(objectPath, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  });

  if (error) throw new Error(`Could not upload ${file.name}: ${error.message}`);
  return objectPath;
}

export async function removeMemoryMedia(paths: string[]): Promise<void> {
  const storagePaths = [...new Set(paths.filter(isPersistentMediaPath))];
  if (storagePaths.length === 0) return;

  const { error } = await supabase.storage.from(MEMORY_MEDIA_BUCKET).remove(storagePaths);
  if (error) throw new Error(`Could not remove stored media: ${error.message}`);
  storagePaths.forEach((path) => signedUrlCache.delete(path));
}

export async function getSignedMemoryMediaUrl(path: string, refresh = false): Promise<string> {
  if (!isPersistentMediaPath(path)) throw new Error('This legacy media URL is no longer available.');
  const cached = signedUrlCache.get(path);
  if (!refresh && cached && cached.refreshAt > Date.now()) return cached.url;

  const existingRequest = signedUrlRequests.get(path);
  if (!refresh && existingRequest) return existingRequest;

  const request = supabase.storage
    .from(MEMORY_MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS)
    .then(({ data, error }) => {
      if (error || !data?.signedUrl) {
        throw new Error(error?.message || 'Could not load this private media.');
      }
      signedUrlCache.set(path, {
        url: data.signedUrl,
        refreshAt: Date.now() + SIGNED_URL_REFRESH_MS,
      });
      return data.signedUrl;
    })
    .finally(() => signedUrlRequests.delete(path));

  signedUrlRequests.set(path, request);
  return request;
}

export const SIGNED_URL_REFRESH_INTERVAL_MS = SIGNED_URL_REFRESH_MS;
