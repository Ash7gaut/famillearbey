import { create } from 'zustand';
import { requireSupabase } from '../lib/supabase';
import { api } from '../services/api';
import type { Album, AlbumVisibility, Photo } from '../types';

interface AlbumState {
  albums: Album[];
  albumsLoaded: boolean;
  error: string | null;
  /** Album demandé par la page détail ; `currentAlbum` et `photos` ne sont posés que pour lui. */
  detailId: string | null;
  currentAlbum: Album | null;
  photos: Photo[];
  detailError: string | null;
  fetchAlbums: () => Promise<void>;
  fetchAlbumDetail: (id: string) => Promise<void>;
  /** Rafraîchit les photos sans état de chargement (derniers commentaires). */
  refreshPhotos: (albumId: string) => Promise<void>;
  createAlbum: (data: {
    title: string;
    description?: string;
    event_date?: string;
    visibility?: AlbumVisibility;
  }) => Promise<Album>;
  deleteAlbum: (id: string) => Promise<void>;
  uploadPhoto: (albumId: string, file: File, caption?: string) => Promise<Photo>;
  deletePhoto: (photoId: string) => Promise<void>;
}

/** Certains navigateurs ne renseignent pas le type des HEIC/HEIF/AVIF. */
function imageContentType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  return ext === 'heic' || ext === 'heif' || ext === 'avif' ? `image/${ext}` : '';
}

export const useAlbumStore = create<AlbumState>((set, get) => ({
  albums: [],
  albumsLoaded: false,
  error: null,
  detailId: null,
  currentAlbum: null,
  photos: [],
  detailError: null,

  fetchAlbums: async () => {
    set({ error: null });
    try {
      const albums = await api.get<Album[]>('/albums');
      set({ albums, albumsLoaded: true });
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  fetchAlbumDetail: async (id) => {
    set({ detailId: id, detailError: null });
    if (get().currentAlbum?.id !== id) set({ currentAlbum: null, photos: [] });
    try {
      const [album, photos] = await Promise.all([
        api.get<Album>(`/albums/${id}`),
        api.get<Photo[]>(`/photos/album/${id}`),
      ]);
      if (get().detailId === id) set({ currentAlbum: album, photos });
    } catch (err) {
      if (get().detailId === id) set({ detailError: (err as Error).message });
    }
  },

  refreshPhotos: async (albumId) => {
    try {
      const photos = await api.get<Photo[]>(`/photos/album/${albumId}`);
      if (get().currentAlbum?.id === albumId) set({ photos });
    } catch {
      // on garde les photos déjà affichées
    }
  },

  createAlbum: async (data) => {
    const album = await api.post<Album>('/albums', data);
    set({ albums: [album, ...get().albums] });
    return album;
  },

  deleteAlbum: async (id) => {
    await api.delete(`/albums/${id}`);
    set({
      albums: get().albums.filter((album) => album.id !== id),
      currentAlbum: get().currentAlbum?.id === id ? null : get().currentAlbum,
      photos: get().currentAlbum?.id === id ? [] : get().photos,
    });
  },

  uploadPhoto: async (albumId, file, caption) => {
    // Envoi direct vers Storage (la fonction Vercel refuse les corps > 4,5 Mo), puis confirmation.
    const contentType = imageContentType(file);
    const { path, token } = await api.post<{ path: string; token: string }>(
      `/photos/album/${albumId}/upload-url`,
      { contentType, size: file.size },
    );
    // Storage retient le type du Blob, pas l'option : on le corrige s'il est vide (HEIC).
    const body = file.type === contentType ? file : new Blob([file], { type: contentType });
    const { error } = await requireSupabase()
      .storage.from('albums')
      .uploadToSignedUrl(path, token, body, { contentType });
    if (error) throw new Error(error.message);
    const photo = await api.post<Photo>(`/photos/album/${albumId}`, { path, caption });
    if (get().currentAlbum?.id === albumId) {
      set({ photos: [photo, ...get().photos.filter((item) => item.id !== photo.id)] });
      if (!get().currentAlbum?.cover_url) {
        set({
          currentAlbum: get().currentAlbum
            ? { ...get().currentAlbum!, cover_url: photo.url }
            : null,
        });
      }
    }
    set({
      albums: get().albums.map((album) =>
        album.id === albumId && !album.cover_url ? { ...album, cover_url: photo.url } : album,
      ),
    });
    return photo;
  },

  deletePhoto: async (photoId) => {
    const photo = get().photos.find((item) => item.id === photoId);
    await api.delete(`/photos/${photoId}`);

    const nextPhotos = get().photos.filter((item) => item.id !== photoId);
    const albumId = photo?.album_id ?? get().currentAlbum?.id;

    set({ photos: nextPhotos });

    if (albumId && get().currentAlbum?.cover_url === photo?.url) {
      const nextCover = nextPhotos[0]?.url ?? null;
      const currentAlbum = get().currentAlbum;
      set({
        currentAlbum:
          currentAlbum && currentAlbum.id === albumId
            ? { ...currentAlbum, cover_url: nextCover }
            : currentAlbum,
        albums: get().albums.map((album) =>
          album.id === albumId ? { ...album, cover_url: nextCover } : album,
        ),
      });
    }
  },
}));
