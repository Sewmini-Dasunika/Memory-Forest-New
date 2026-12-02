import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_MEDIA_PER_MEMORY, validateMediaContent } from '@/lib/memoryMedia';

export interface MediaDraft {
  id: string;
  file: File;
  previewUrl: string;
}

export function useMediaDraft() {
  const [files, setFiles] = useState<MediaDraft[]>([]);
  const [error, setError] = useState('');
  const filesRef = useRef<MediaDraft[]>([]);

  useEffect(() => () => {
    filesRef.current.forEach((draft) => URL.revokeObjectURL(draft.previewUrl));
  }, []);

  const addFiles = useCallback(async (
    selectedFiles: FileList | File[],
    options: { replace?: boolean; currentCount?: number; maxCount?: number } = {},
  ) => {
    setError('');
    const candidates = Array.from(selectedFiles);
    if (candidates.length === 0) return false;

    const replace = options.replace ?? false;
    const currentCount = replace ? 0 : options.currentCount ?? filesRef.current.length;
    const maxCount = options.maxCount ?? MAX_MEDIA_PER_MEMORY;
    if (currentCount + candidates.length > maxCount) {
      setError(`A memory can contain at most ${maxCount} media files.`);
      return false;
    }

    for (const file of candidates) {
      try {
        const validation = await validateMediaContent(file);
        if (!validation.valid) {
          setError(validation.error || 'Invalid media file.');
          return false;
        }
      } catch (validationError) {
        setError(validationError instanceof Error ? validationError.message : 'Could not inspect the selected media file.');
        return false;
      }
    }

    const next = candidates.map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    if (replace) {
      filesRef.current.forEach((draft) => URL.revokeObjectURL(draft.previewUrl));
      filesRef.current = next;
      setFiles(next);
    } else {
      filesRef.current = [...filesRef.current, ...next];
      setFiles(filesRef.current);
    }
    return true;
  }, []);

  const removeFile = useCallback((id: string) => {
    const removed = filesRef.current.find((draft) => draft.id === id);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    filesRef.current = filesRef.current.filter((draft) => draft.id !== id);
    setFiles(filesRef.current);
  }, []);

  const clearFiles = useCallback(() => {
    filesRef.current.forEach((draft) => URL.revokeObjectURL(draft.previewUrl));
    filesRef.current = [];
    setFiles([]);
  }, []);

  return { files, error, addFiles, removeFile, clearFiles, setError };
}
