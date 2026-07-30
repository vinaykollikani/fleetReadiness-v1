import { create } from 'zustand';

export interface PendingPhoto {
  file: File;
  previewUrl: string;
}

interface DefectFormState {
  photos: PendingPhoto[];
  addPhotos: (files: File[]) => void;
  removePhoto: (index: number) => void;
  reset: () => void;
}

const MAX_PHOTOS = 10;

// Photo attachments live outside react-hook-form: they're File objects with
// object-URL previews that need explicit revoke-on-remove/reset, which doesn't
// fit RHF's field-registration model as naturally as text/select/radio inputs do.
export const useDefectFormStore = create<DefectFormState>((set, get) => ({
  photos: [],
  addPhotos: (files) => {
    const room = MAX_PHOTOS - get().photos.length;
    if (room <= 0) return;
    const next = files.slice(0, room).map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
    set((state) => ({ photos: [...state.photos, ...next] }));
  },
  removePhoto: (index) => {
    set((state) => {
      const target = state.photos[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return { photos: state.photos.filter((_, i) => i !== index) };
    });
  },
  reset: () => {
    get().photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
    set({ photos: [] });
  },
}));

export const MAX_DEFECT_PHOTOS = MAX_PHOTOS;
