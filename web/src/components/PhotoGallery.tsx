import { useCallback, useEffect, useState } from 'react';
import { ArrowDownTrayIcon, ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from '@heroicons/react/24/outline';

interface PhotoGalleryProps {
  photoUrls: string[];
}

export default function PhotoGallery({ photoUrls }: PhotoGalleryProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const close = useCallback(() => setLightboxIndex(null), []);
  const showPrev = useCallback(() => setLightboxIndex((index) => (index === null ? null : (index - 1 + photoUrls.length) % photoUrls.length)), [photoUrls.length]);
  const showNext = useCallback(() => setLightboxIndex((index) => (index === null ? null : (index + 1) % photoUrls.length)), [photoUrls.length]);

  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') showPrev();
      if (event.key === 'ArrowRight') showNext();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, close, showPrev, showNext]);

  if (photoUrls.length === 0) {
    return null;
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-900 mb-3">Photos</h3>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {photoUrls.map((url, index) => (
          <button
            key={url}
            type="button"
            onClick={() => setLightboxIndex(index)}
            className="aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Defect photo ${index + 1}`} className="h-full w-full object-cover hover:opacity-90 transition" />
          </button>
        ))}
      </div>

      {lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center animate-fadeIn"
          onClick={close}
          onTouchStart={(event) => {
            (event.currentTarget as HTMLDivElement).dataset.touchStartX = String(event.touches[0].clientX);
          }}
          onTouchEnd={(event) => {
            const startX = Number((event.currentTarget as HTMLDivElement).dataset.touchStartX ?? 0);
            const deltaX = event.changedTouches[0].clientX - startX;
            if (deltaX > 50) showPrev();
            if (deltaX < -50) showNext();
          }}
        >
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className="absolute top-4 right-4 text-white hover:text-gray-300"
          >
            <XMarkIcon className="h-8 w-8" />
          </button>

          {photoUrls.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(event) => {
                event.stopPropagation();
                showPrev();
              }}
              className="absolute left-4 text-white hover:text-gray-300"
            >
              <ChevronLeftIcon className="h-8 w-8" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrls[lightboxIndex]}
            alt={`Defect photo ${lightboxIndex + 1}`}
            className="max-h-[85vh] max-w-[85vw] object-contain"
            onClick={(event) => event.stopPropagation()}
          />

          {photoUrls.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={(event) => {
                event.stopPropagation();
                showNext();
              }}
              className="absolute right-4 text-white hover:text-gray-300"
            >
              <ChevronRightIcon className="h-8 w-8" />
            </button>
          )}

          <a
            href={photoUrls[lightboxIndex]}
            download
            onClick={(event) => event.stopPropagation()}
            className="absolute bottom-4 inline-flex items-center gap-1.5 text-white hover:text-gray-300 text-sm"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            Download
          </a>
        </div>
      )}
    </div>
  );
}
