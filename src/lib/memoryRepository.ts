import { supabase } from '@/integrations/supabase/client';
import { MemoryCreateInput, MemoryUpdateInput } from '@/types/memory';
import { removeMemoryMedia, uploadMemoryMedia } from '@/lib/memoryMedia';
import type { Tables } from '@/integrations/supabase/types';

type MemoryRow = Tables<'memories'>;

function asError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return new Error(error.message);
  }
  return new Error('Database operation failed.');
}

async function uploadMediaFiles(
  userId: string,
  memoryId: string,
  files: File[],
  onProgress: (completed: number, total: number) => void,
  paths: string[],
): Promise<void> {
  for (const [index, file] of files.entries()) {
    paths.push(await uploadMemoryMedia(userId, memoryId, file));
    onProgress(index + 1, files.length);
  }
}

async function removeAfterFailure(paths: string[], cause: unknown): Promise<never> {
  const operationError = asError(cause);
  try {
    await removeMemoryMedia(paths);
  } catch (cleanupError) {
    const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : 'Media cleanup failed.';
    throw new Error(`${operationError.message} Uploaded files also need cleanup: ${cleanupMessage}`);
  }
  throw operationError;
}

export async function createMemoryWithMedia(
  userId: string,
  memoryId: string,
  input: MemoryCreateInput,
  onProgress: (completed: number, total: number) => void,
): Promise<MemoryRow> {
  const uploadedPaths: string[] = [];
  try {
    await uploadMediaFiles(userId, memoryId, input.mediaFiles, onProgress, uploadedPaths);
    if (uploadedPaths.length === 0) throw new Error('Add at least one media file.');

    const { data, error } = await supabase
      .from('memories')
      .insert({
        id: memoryId,
        user_id: userId,
        image_url: uploadedPaths[0],
        image_urls: uploadedPaths,
        is_collection: input.isCollection && uploadedPaths.length > 1,
        description: input.description,
        emotion: input.emotion,
        memory_date: input.memoryDate,
        event_name: input.eventName || null,
        connections: input.connections || [],
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    if (uploadedPaths.length) return removeAfterFailure(uploadedPaths, error);
    throw error;
  }
}

export async function updateMemoryWithMedia(
  actorId: string,
  memoryId: string,
  existingPaths: string[],
  input: MemoryUpdateInput,
  onProgress: (completed: number, total: number) => void,
): Promise<{ memory: MemoryRow; cleanupError?: Error }> {
  const uploadedPaths: string[] = [];
  await uploadMediaFiles(actorId, memoryId, input.mediaFiles, onProgress, uploadedPaths)
    .catch((error: unknown) => removeAfterFailure(uploadedPaths, error));
  const mediaPaths = [...input.mediaPaths, ...uploadedPaths];
  if (mediaPaths.length === 0) throw new Error('A memory must have at least one media file.');
  if (mediaPaths.some((path) => {
    const [pathOwner, pathMemory] = path.split('/');
    return pathOwner !== actorId || pathMemory !== memoryId;
  })) {
    return removeAfterFailure(uploadedPaths, new Error('This memory contains an invalid media path.'));
  }

  const { data, error } = await supabase
    .from('memories')
    .update({
      image_url: mediaPaths[0],
      image_urls: mediaPaths,
      is_collection: input.isCollection && mediaPaths.length > 1,
      description: input.description,
      emotion: input.emotion,
      memory_date: input.memoryDate,
      event_name: input.eventName || null,
    })
    .eq('id', memoryId)
    .eq('user_id', actorId)
    .select()
    .single();

  if (error) return removeAfterFailure(uploadedPaths, error);

  const removedPaths = existingPaths.filter((path) => !mediaPaths.includes(path));
  try {
    await removeMemoryMedia(removedPaths);
    return { memory: data };
  } catch (cleanupError) {
    return {
      memory: data,
      cleanupError: cleanupError instanceof Error ? cleanupError : new Error('Old media cleanup failed.'),
    };
  }
}

export async function deleteMemoryForOwner(
  ownerId: string,
  memoryId: string,
  mediaPaths: string[],
): Promise<{ cleanupError?: Error }> {
  const { data, error } = await supabase
    .from('memories')
    .delete()
    .eq('id', memoryId)
    .eq('user_id', ownerId)
    .select('id')
    .maybeSingle();

  if (error || !data) throw new Error(error?.message || 'You do not own this memory.');

  try {
    await removeMemoryMedia(mediaPaths);
    return {};
  } catch (cleanupError) {
    return {
      cleanupError: cleanupError instanceof Error ? cleanupError : new Error('Memory media cleanup failed.'),
    };
  }
}
