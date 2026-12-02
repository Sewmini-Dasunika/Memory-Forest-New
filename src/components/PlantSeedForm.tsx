import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Upload, Leaf, Image as ImageIcon, X, CalendarDays, LoaderCircle } from 'lucide-react';
import { Emotion, MemoryCreateInput } from '@/types/memory';
import { MAX_MEDIA_PER_MEMORY } from '@/lib/memoryMedia';
import { useMediaDraft } from '@/hooks/useMediaDraft';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FriendTagPicker } from './FriendTagPicker';
import { toggleFriendSelection } from '@/lib/socialForest';

interface PlantSeedFormProps {
  onPlant: (memory: MemoryCreateInput, onProgress: (completed: number, total: number) => void) => Promise<boolean>;
  connections?: string[];
  userId?: string;
}

const EMOTIONS: { value: Emotion; label: string }[] = [
  { value: 'Normal', label: '🌿 Normal' },
  { value: 'Happy', label: '✨ Happy' },
  { value: 'Sad', label: '💧 Sad' },
  { value: 'Special', label: '⭐ Special' },
];

const ACCEPTED_MEDIA = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm';

export function PlantSeedForm({ onPlant, connections = [], userId }: PlantSeedFormProps) {
  const [isCollection, setIsCollection] = useState(false);
  const { files, error: fileError, addFiles, removeFile, clearFiles } = useMediaDraft();
  const [description, setDescription] = useState('');
  const [eventName, setEventName] = useState('');
  const [emotion, setEmotion] = useState<Emotion>('Normal');
  const [memoryDate, setMemoryDate] = useState('');
  const [taggedConnections, setTaggedConnections] = useState<string[]>([]);
  const [taggedUserIds, setTaggedUserIds] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState('');
  const [submitError, setSubmitError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (selected: FileList | File[]) => {
    await addFiles(selected, {
      replace: !isCollection,
      currentCount: isCollection ? files.length : 0,
      maxCount: isCollection ? MAX_MEDIA_PER_MEMORY : 1,
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || files.length === 0 || !description.trim() || !memoryDate) return;
    setSubmitting(true);
    setSubmitError('');
    setProgress('Preparing media…');
    try {
      const succeeded = await onPlant({
        mediaFiles: files.map((draft) => draft.file),
        isCollection: isCollection && files.length > 1,
        description: description.trim(),
        eventName: eventName.trim(),
        emotion,
        memoryDate,
        connections: taggedConnections.length > 0 ? taggedConnections : undefined,
        taggedUserIds: taggedUserIds.length > 0 ? taggedUserIds : undefined,
      }, (completed, total) => setProgress(`Uploading media ${completed} of ${total}…`));
      if (!succeeded) return;

      clearFiles();
      setDescription('');
      setEventName('');
      setEmotion('Normal');
      setMemoryDate('');
      setTaggedConnections([]);
      setTaggedUserIds([]);
      setProgress('');
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not save this memory.');
    } finally {
      setSubmitting(false);
    }
  };

  const isValid = files.length > 0 && !!description.trim() && !!memoryDate;

  return (
    <motion.form
      onSubmit={handleSubmit}
      className="scrollbar-thin flex h-full min-h-0 flex-col gap-4 overflow-y-auto"
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
    >
      <div className="flex items-center gap-3 pb-2 border-b border-border">
        <div className="p-2 rounded-lg bg-primary/20"><Leaf className="w-5 h-5 text-primary" /></div>
        <div>
          <h2 className="font-display text-lg text-foreground">Plant a Seed</h2>
          <p className="text-xs text-muted-foreground">Each memory grows your tree</p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Memory Type</label>
        <ToggleGroup
          type="single"
          value={isCollection ? 'collection' : 'single'}
          onValueChange={(value) => {
            if (!value) return;
            const collection = value === 'collection';
            setIsCollection(collection);
            if (!collection) files.slice(1).forEach((draft) => removeFile(draft.id));
          }}
          className="w-full grid grid-cols-2 gap-0 bg-muted rounded-lg p-1 border border-border"
        >
          <ToggleGroupItem value="single" className="text-xs py-2 rounded-md data-[state=on]:bg-primary/20 data-[state=on]:text-primary">🍃 Single Leaf</ToggleGroupItem>
          <ToggleGroupItem value="collection" className="text-xs py-2 rounded-md data-[state=on]:bg-primary/20 data-[state=on]:text-primary">🌿 Vine Collection</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          {isCollection ? 'Collection Media' : 'Memory Media'}
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_MEDIA}
          multiple={isCollection}
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void handleFiles(event.target.files);
          }}
        />
        {files.length === 0 ? (
          <motion.div
            className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${isDragging ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/60 hover:bg-muted/30'}`}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              if (event.dataTransfer.files.length) void handleFiles(event.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
          >
            <div className="flex flex-col items-center gap-2">
              <div className="p-3 rounded-full bg-muted"><Upload className="w-5 h-5 text-muted-foreground" /></div>
              <p className="text-sm text-muted-foreground">Drop {isCollection ? 'files' : 'a file'} or <span className="text-primary">browse</span></p>
              <p className="text-xs text-muted-foreground/80">JPEG, PNG, WebP, GIF (20 MB) · MP4, WebM (50 MB)</p>
            </div>
          </motion.div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className={`grid ${files.length === 1 ? 'grid-cols-1' : 'grid-cols-3'} gap-2`}>
              {files.map((draft) => (
                <div key={draft.id} className="relative rounded-xl overflow-hidden border border-border aspect-square bg-muted">
                  {draft.file.type.startsWith('video/') ? (
                    <video src={draft.previewUrl} className="w-full h-full object-cover" muted playsInline controls />
                  ) : (
                    <img src={draft.previewUrl} alt={draft.file.name} className="w-full h-full object-cover" />
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${draft.file.name}`}
                    onClick={() => removeFile(draft.id)}
                    className="absolute top-1 right-1 p-1 rounded-full bg-background/90 border border-border"
                  >
                    <X className="w-3 h-3 text-foreground" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-foreground/80 flex items-center gap-1">
                <ImageIcon className="w-3 h-3" /> {files.length} file{files.length === 1 ? '' : 's'} ready
              </span>
              {isCollection && files.length < MAX_MEDIA_PER_MEMORY && (
                <button type="button" onClick={() => fileInputRef.current?.click()} className="text-xs text-primary hover:underline">+ Add more</button>
              )}
            </div>
          </div>
        )}
        {fileError && <p role="alert" className="text-xs text-destructive">{fileError}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <CalendarDays className="w-3.5 h-3.5" /> Date of Memory
        </label>
        <input
          type="date"
          value={memoryDate}
          onChange={(event) => setMemoryDate(event.target.value)}
          max={new Date().toISOString().split('T')[0]}
          required
          className="w-full rounded-lg bg-muted border border-border text-sm text-foreground px-3 py-2 [color-scheme:dark]"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Event Name <span className="normal-case">(optional)</span></label>
        <input
          value={eventName}
          onChange={(event) => setEventName(event.target.value)}
          maxLength={100}
          placeholder="e.g. Graduation day"
          className="w-full rounded-lg bg-muted border border-border text-sm text-foreground placeholder:text-muted-foreground px-3 py-2"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Description</label>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="What does this memory mean to you..."
          rows={3}
          required
          maxLength={2000}
          className="w-full rounded-lg bg-muted border border-border text-sm text-foreground placeholder:text-muted-foreground px-3 py-2 resize-none"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Emotion</label>
        <div className="grid grid-cols-2 gap-2">
          {EMOTIONS.map((item) => (
            <motion.button
              key={item.value}
              type="button"
              onClick={() => setEmotion(item.value)}
              className={`text-sm py-2 px-3 rounded-lg border-2 text-left ${emotion === item.value ? 'border-primary bg-primary/15 text-foreground' : 'border-border bg-muted/40 text-muted-foreground'}`}
            >
              {item.label}
            </motion.button>
          ))}
        </div>
      </div>

      {userId && (
        <FriendTagPicker
          userId={userId}
          selectedIds={taggedUserIds}
          onToggle={(id) => setTaggedUserIds((previous) => toggleFriendSelection(previous, id, userId))}
        />
      )}

      <div className="mt-auto pt-2">
        <motion.button
          type="submit"
          disabled={!isValid || submitting}
          className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-40 flex items-center justify-center gap-2"
        >
          {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Leaf className="w-4 h-4" />}
          {submitting ? progress || 'Saving…' : isCollection ? 'Plant Vine Collection' : 'Plant Memory'}
        </motion.button>
        {submitError && <p role="alert" className="text-xs text-destructive text-center mt-2">{submitError}</p>}
        {!isValid && !submitError && (
          <p className="text-xs text-muted-foreground text-center mt-2">
            {files.length === 0 ? 'Add media' : !memoryDate ? 'Pick a date' : 'Add a description'} to continue
          </p>
        )}
      </div>
    </motion.form>
  );
}
