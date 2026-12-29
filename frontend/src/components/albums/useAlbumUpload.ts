import { useState } from 'react';
import { useAlbumStore } from '../../stores/albumStore';

/** Envoi séquentiel : la couverture est posée par la première photo côté API. */
export function useAlbumUpload(albumId: string) {
  const uploadPhoto = useAlbumStore((s) => s.uploadPhoto);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [failed, setFailed] = useState<File[]>([]);

  async function upload(files: File[]) {
    if (files.length === 0) return;
    setFailed([]);
    const errors: File[] = [];
    for (const [index, file] of files.entries()) {
      setProgress({ current: index + 1, total: files.length });
      try {
        await uploadPhoto(albumId, file);
      } catch {
        errors.push(file);
      }
    }
    setProgress(null);
    setFailed(errors);
  }

  return { progress, failed, upload };
}
