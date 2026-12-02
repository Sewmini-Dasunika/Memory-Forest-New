import { useEffect, useRef, useState } from 'react';
import { ImageOff, LoaderCircle, Video } from 'lucide-react';
import {
  getSignedMemoryMediaUrl,
  isPersistentMediaPath,
  isVideoMediaPath,
  SIGNED_URL_REFRESH_INTERVAL_MS,
} from '@/lib/memoryMedia';

interface MemoryMediaProps {
  path?: string | null;
  alt: string;
  className?: string;
  mediaClassName?: string;
  controls?: boolean;
  muted?: boolean;
  autoPlay?: boolean;
  compactFallback?: boolean;
  onUnavailable?: (path: string) => void;
}

export function MemoryMedia({
  path,
  alt,
  className = '',
  mediaClassName = 'h-full w-full object-cover',
  controls = false,
  muted = true,
  autoPlay = false,
  compactFallback = false,
  onUnavailable,
}: MemoryMediaProps) {
  const [url, setUrl] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const refreshedAfterMediaError = useRef(false);
  const isVideo = path ? isVideoMediaPath(path) : false;

  useEffect(() => {
    let active = true;

    const loadUrl = async (refresh = false) => {
      if (!path || !isPersistentMediaPath(path)) {
        setUnavailable(true);
        onUnavailable?.(path || '');
        return;
      }
      setLoading(true);
      try {
        const signedUrl = await getSignedMemoryMediaUrl(path, refresh);
        if (active) {
          setUrl(signedUrl);
          setUnavailable(false);
          setLoading(false);
        }
      } catch {
        if (active) {
          setUnavailable(true);
          setLoading(false);
          onUnavailable?.(path);
        }
      }
    };

    setUrl('');
    setUnavailable(false);
    refreshedAfterMediaError.current = false;
    void loadUrl();
    const timer = setInterval(() => void loadUrl(true), SIGNED_URL_REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, onUnavailable]);

  const markUnavailable = async () => {
    if (path && isPersistentMediaPath(path) && !refreshedAfterMediaError.current) {
      refreshedAfterMediaError.current = true;
      try {
        const signedUrl = await getSignedMemoryMediaUrl(path, true);
        setUrl(signedUrl);
        setUnavailable(false);
        return;
      } catch {
        setUrl('');
      }
    }
    setUnavailable(true);
    onUnavailable?.(path || '');
  };

  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-forest-canopy via-forest-moss/50 to-background [container-type:size] ${className}`}>
      {loading && !unavailable && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/35">
          <LoaderCircle className="h-5 w-5 animate-spin text-primary" aria-label="Loading media" />
        </div>
      )}
      {!unavailable && url && (
        isVideo ? (
          <video
            src={url}
            className={mediaClassName}
            controls={controls}
            muted={muted}
            autoPlay={autoPlay}
            playsInline
            preload="metadata"
            onError={markUnavailable}
            aria-label={alt}
          />
        ) : (
          <img
            src={url}
            alt={alt}
            className={mediaClassName}
            onError={markUnavailable}
          />
        )
      )}
      {unavailable && (
        <div
          className={`absolute inset-0 flex min-h-0 min-w-0 flex-col items-center justify-center gap-1 overflow-hidden p-1 text-center text-foreground/80 ${compactFallback ? 'bg-gradient-to-br from-forest-moss/40 to-background/50' : ''}`}
          role="img"
          aria-label={compactFallback ? 'Memory media unavailable; original file cannot be recovered' : 'Memory media unavailable'}
        >
          {isVideo
            ? <Video className="h-[min(1.5rem,70cqmin)] w-[min(1.5rem,70cqmin)] shrink-0 text-primary/80" />
            : <ImageOff className="h-[min(1.5rem,70cqmin)] w-[min(1.5rem,70cqmin)] shrink-0 text-primary/80" />}
          {!compactFallback && (
            <>
              <span className="max-w-full overflow-hidden text-[clamp(6px,22cqmin,10px)] leading-tight [overflow-wrap:anywhere]">Memory media unavailable</span>
              <span className="max-w-full overflow-hidden text-[clamp(5px,16cqmin,9px)] leading-tight text-muted-foreground [overflow-wrap:anywhere]">The original file cannot be recovered</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
