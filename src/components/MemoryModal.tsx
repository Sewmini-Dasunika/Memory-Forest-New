import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X, Trash2, ChevronLeft, ChevronRight, Pencil, Save, LoaderCircle, Plus, ImageOff, TreePine } from 'lucide-react';
import { Emotion, Memory, MemoryUpdateInput } from '@/types/memory';
import { useMediaDraft } from '@/hooks/useMediaDraft';
import { MAX_MEDIA_PER_MEMORY } from '@/lib/memoryMedia';
import { MemoryMedia } from '@/components/MemoryMedia';

interface MemoryModalProps {
  memory: Memory | null;
  onClose: () => void;
  onDelete?: (id: string) => Promise<boolean>;
  onUpdate?: (
    id: string,
    update: MemoryUpdateInput,
    onProgress: (completed: number, total: number) => void,
  ) => Promise<boolean>;
  isPlaced?: boolean;
  onPlacementChange?: (memoryId: string, place: boolean) => Promise<boolean>;
}

const EMOTIONS: Emotion[] = ['Normal', 'Happy', 'Sad', 'Special'];
const MEDIA_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm';

const EMOTION_BADGE: Record<string, string> = {
  Happy: 'bg-forest-happy/20 text-forest-happy border border-forest-happy/40',
  Sad: 'bg-forest-sad/20 text-forest-sad border border-forest-sad/40',
  Special: 'bg-forest-special/20 text-forest-special border border-forest-special/40',
  Normal: 'bg-forest-normal/20 text-forest-normal border border-forest-normal/40',
};

const EMOTION_EMOJI: Record<string, string> = {
  Happy: '✨', Sad: '💧', Special: '⭐', Normal: '🌿',
};

function getMemoryPaths(memory: Memory): string[] {
  return memory.imageUrls?.length ? memory.imageUrls : memory.imageUrl ? [memory.imageUrl] : [];
}

export function MemoryModal({
  memory,
  onClose,
  onDelete,
  onUpdate,
  isPlaced = false,
  onPlacementChange,
}: MemoryModalProps) {
  const [currentImage, setCurrentImage] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [placementSaving, setPlacementSaving] = useState(false);
  const [description, setDescription] = useState('');
  const [memoryDate, setMemoryDate] = useState('');
  const [eventName, setEventName] = useState('');
  const [emotion, setEmotion] = useState<Emotion>('Normal');
  const [mediaPaths, setMediaPaths] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [uploadProgress, setUploadProgress] = useState('');
  const { files, error: fileError, addFiles, removeFile, clearFiles } = useMediaDraft();

  useEffect(() => {
    setCurrentImage(0);
    setEditing(false);
    setMessage('');
    clearFiles();
    if (!memory) return;
    setDescription(memory.description);
    setMemoryDate(memory.memoryDate);
    setEventName(memory.eventName || '');
    setEmotion(memory.emotion);
    setMediaPaths(getMemoryPaths(memory));
  }, [memory, clearFiles]);

  const images = memory ? getMemoryPaths(memory) : [];
  const selectedMedia = editing ? mediaPaths : images;
  const isCollection = images.length > 1;
  const formattedDate = memory?.memoryDate
    ? new Date(memory.memoryDate + 'T00:00:00').toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric',
      })
    : '';

  const handleDelete = async () => {
    if (!memory || !onDelete || !window.confirm('Delete this memory? This cannot be undone.')) return;
    setDeleting(true);
    const deleted = await onDelete(memory.id);
    setDeleting(false);
    if (deleted) onClose();
  };

  const handlePlacementChange = async () => {
    if (!memory || !onPlacementChange || placementSaving) return;
    setPlacementSaving(true);
    setMessage('');
    const succeeded = await onPlacementChange(memory.id, !isPlaced);
    setPlacementSaving(false);
    if (!succeeded) setMessage('Could not update this memory’s placement. Your existing tree is unchanged.');
  };

  const handleSave = async () => {
    if (!memory || !onUpdate || selectedMedia.length + files.length === 0) return;
    setSaving(true);
    setMessage('');
    setUploadProgress(files.length ? 'Uploading…' : 'Saving…');
    const succeeded = await onUpdate(memory.id, {
      mediaFiles: files.map((draft) => draft.file),
      mediaPaths,
      isCollection: mediaPaths.length + files.length > 1,
      description: description.trim(),
      emotion,
      memoryDate,
      eventName: eventName.trim(),
    }, (completed, total) => setUploadProgress(`Uploading media ${completed} of ${total}…`));
    setSaving(false);
    setUploadProgress('');
    if (succeeded) {
      clearFiles();
      setEditing(false);
    } else {
      setMessage('Could not save your changes. Your existing memory is unchanged.');
    }
  };

  const handleClose = () => {
    clearFiles();
    setEditing(false);
    onClose();
  };

  return (
    <DialogPrimitive.Root
      open={Boolean(memory)}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogPrimitive.Portal forceMount>
        <div className="contents">
          <AnimatePresence>
            {memory && (
              <>
              <DialogPrimitive.Overlay asChild forceMount>
                <motion.div
                  key="backdrop"
                  className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                />
              </DialogPrimitive.Overlay>
              <DialogPrimitive.Content asChild forceMount>
                <motion.div
                  key="modal"
                  className="fixed inset-0 z-[80] flex items-center justify-center p-4 pointer-events-none"
                  initial={{ opacity: 0, scale: 0.9, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: 8 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                >
                  <DialogPrimitive.Title className="sr-only">
                    Memory details
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">
                    {memory.description}
                  </DialogPrimitive.Description>
            <div
              className="pointer-events-auto relative w-full max-w-lg max-h-[92vh] rounded-2xl overflow-hidden border border-white/10 shadow-2xl flex flex-col"
              style={{ background: 'linear-gradient(135deg, hsl(150 18% 10% / 0.98), hsl(180 18% 8% / 0.99))' }}
            >
              <button onClick={handleClose} aria-label="Close memory" className="absolute top-3 right-3 z-20 p-1.5 rounded-full bg-black/60 hover:bg-black/80 border border-white/15 text-white">
                <X className="w-4 h-4" />
              </button>

              <div className="w-full aspect-[4/3] overflow-hidden relative flex-shrink-0">
                {selectedMedia.length > 0 ? (
                  <AnimatePresence mode="wait">
                    <motion.div key={`${memory.id}-${currentImage}-${selectedMedia[currentImage]}`} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      <MemoryMedia path={selectedMedia[currentImage]} alt={memory.description} className="h-full w-full" controls mediaClassName="h-full w-full object-contain" />
                    </motion.div>
                  </AnimatePresence>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                    <ImageOff className="h-8 w-8" />
                    <span className="text-sm">No media available</span>
                  </div>
                )}
                {selectedMedia.length > 1 && (
                  <>
                    <button aria-label="Previous media" onClick={() => setCurrentImage((current) => (current - 1 + selectedMedia.length) % selectedMedia.length)} className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white">
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button aria-label="Next media" onClick={() => setCurrentImage((current) => (current + 1) % selectedMedia.length)} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white">
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded-full bg-black/60 text-white text-xs">
                      {currentImage + 1} / {selectedMedia.length}
                    </div>
                  </>
                )}
              </div>

              <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto">
                {editing ? (
                  <>
                    <label className="text-xs text-muted-foreground">Description
                      <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} className="mt-1 w-full rounded-lg bg-muted border border-border p-2 text-sm text-foreground" />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-xs text-muted-foreground">Date
                        <input type="date" value={memoryDate} max={new Date().toISOString().split('T')[0]} onChange={(event) => setMemoryDate(event.target.value)} className="mt-1 w-full rounded-lg bg-muted border border-border p-2 text-sm text-foreground [color-scheme:dark]" />
                      </label>
                      <label className="text-xs text-muted-foreground">Event name
                        <input value={eventName} maxLength={100} onChange={(event) => setEventName(event.target.value)} className="mt-1 w-full rounded-lg bg-muted border border-border p-2 text-sm text-foreground" />
                      </label>
                    </div>
                    <label className="text-xs text-muted-foreground">Emotion
                      <select value={emotion} onChange={(event) => setEmotion(event.target.value as Emotion)} className="mt-1 w-full rounded-lg bg-muted border border-border p-2 text-sm text-foreground">
                        {EMOTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </label>

                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">Media (up to {MAX_MEDIA_PER_MEMORY})</span>
                        <label className="inline-flex items-center gap-1 text-xs text-primary cursor-pointer">
                          <Plus className="h-3 w-3" /> Add / replace media
                          <input
                            type="file"
                            accept={MEDIA_ACCEPT}
                            multiple
                            className="sr-only"
                            onChange={(event) => {
                              if (event.target.files) void addFiles(event.target.files, {
                                currentCount: mediaPaths.length + files.length,
                                maxCount: MAX_MEDIA_PER_MEMORY,
                              });
                              event.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      <p className="text-[10px] text-muted-foreground">Remove unavailable originals, then add replacement files. Old browser blob data cannot be recovered.</p>
                      <div className="grid grid-cols-4 gap-2">
                        {mediaPaths.map((path, index) => (
                          <div key={`${path}-${index}`} className="relative aspect-square rounded-lg overflow-hidden">
                            <MemoryMedia path={path} alt={`Existing media ${index + 1}`} className="h-full w-full" />
                            <button type="button" aria-label="Remove existing media" onClick={() => {
                              setMediaPaths((previous) => previous.filter((_, itemIndex) => itemIndex !== index));
                              setCurrentImage(0);
                            }} className="absolute top-1 right-1 rounded-full p-1 bg-black/70 text-white">
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                        {files.map((draft) => (
                          <div key={draft.id} className="relative aspect-square rounded-lg overflow-hidden bg-muted">
                            {draft.file.type.startsWith('video/') ? (
                              <video src={draft.previewUrl} className="h-full w-full object-cover" muted playsInline />
                            ) : (
                              <img src={draft.previewUrl} alt={draft.file.name} className="h-full w-full object-cover" />
                            )}
                            <button type="button" aria-label="Remove new media" onClick={() => removeFile(draft.id)} className="absolute top-1 right-1 rounded-full p-1 bg-black/70 text-white">
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                      {fileError && <p role="alert" className="text-xs text-destructive">{fileError}</p>}
                    </div>

                    {message && <p role="alert" className="text-xs text-destructive">{message}</p>}
                    <div className="flex gap-2">
                      <button type="button" onClick={() => { clearFiles(); setEditing(false); }} disabled={saving} className="flex-1 rounded-xl border border-border py-2 text-sm text-foreground disabled:opacity-50">Cancel</button>
                      <button type="button" onClick={() => void handleSave()} disabled={saving || !description.trim() || !memoryDate || mediaPaths.length + files.length === 0} className="flex-1 rounded-xl bg-primary py-2 text-sm text-primary-foreground disabled:opacity-50 flex items-center justify-center gap-2">
                        {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        {saving ? uploadProgress : 'Save changes'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${EMOTION_BADGE[memory.emotion] || EMOTION_BADGE.Normal}`}>
                        {EMOTION_EMOJI[memory.emotion]} {memory.emotion}
                      </span>
                      {formattedDate && <span className="text-xs px-2.5 py-1 rounded-full bg-white/10 text-muted-foreground border border-white/10">📅 {formattedDate}</span>}
                      {memory.eventName && <span className="text-xs px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/20">{memory.eventName}</span>}
                      {isCollection && <span className="text-xs px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/20">🌿 {images.length} items</span>}
                    </div>

                    {memory.connections && memory.connections.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-muted-foreground">With:</span>
                        {memory.connections.map((connection) => <span key={connection} className="text-xs px-2 py-0.5 rounded-full bg-accent/15 text-foreground border border-accent/20">{connection}</span>)}
                      </div>
                    )}
                    {!memory.isOwner && memory.ownerName && (
                      <p className="text-xs text-muted-foreground">Shared by {memory.ownerName}</p>
                    )}
                    <p className="text-sm text-foreground/90 leading-relaxed">{memory.description}</p>
                    {message && <p role="alert" className="text-xs text-destructive">{message}</p>}
                    {memory.isTagged && !memory.isOwner && onPlacementChange && (
                      <button
                        type="button"
                        onClick={() => void handlePlacementChange()}
                        disabled={placementSaving}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10 py-2.5 text-sm text-primary disabled:opacity-50"
                      >
                        {placementSaving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <TreePine className="h-4 w-4" />}
                        {placementSaving ? 'Updating tree…' : isPlaced ? 'Remove from My Tree' : 'Add to My Tree'}
                      </button>
                    )}
                    {memory.isOwner && (
                      <div className="flex gap-2">
                        {onUpdate && (
                          <button type="button" onClick={() => {
                            setDescription(memory.description);
                            setMemoryDate(memory.memoryDate);
                            setEventName(memory.eventName || '');
                            setEmotion(memory.emotion);
                            setMediaPaths(images);
                            setEditing(true);
                          }} className="flex-1 rounded-xl border border-primary/30 bg-primary/10 py-2.5 text-sm text-primary flex items-center justify-center gap-2">
                            <Pencil className="h-4 w-4" /> Edit memory
                          </button>
                        )}
                        {onDelete && (
                          <button type="button" onClick={() => void handleDelete()} disabled={deleting} className="flex-1 rounded-xl bg-destructive/15 text-destructive border border-destructive/25 py-2.5 text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                            {deleting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete memory
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
                </motion.div>
              </DialogPrimitive.Content>
            </>
            )}
          </AnimatePresence>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
