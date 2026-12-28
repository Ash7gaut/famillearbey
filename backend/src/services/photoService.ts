import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import type { FamilyMember, Photo } from '../types/index.js';
import { canDeletePhoto } from './albumAccessService.js';
import { albumService } from './albumService.js';

const BUCKET = 'albums';
const MAX_PHOTO_SIZE = 10 * 1024 * 1024; // 10 Mo

// Liste blanche (pas de SVG : exécutable dans le navigateur). L'extension est déduite du type.
const PHOTO_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/avif': 'avif',
};

const PHOTO_FILE_NAME = new RegExp(
  `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.(${Object.values(PHOTO_EXTENSIONS).join('|')})$`,
);

function photoExtension(contentType: unknown): string | null {
  return typeof contentType === 'string' && Object.hasOwn(PHOTO_EXTENSIONS, contentType)
    ? PHOTO_EXTENSIONS[contentType]
    : null;
}

function assertPhotoFile(contentType: unknown, size: unknown): string {
  const ext = photoExtension(contentType);
  if (!ext) {
    throw new AppError(400, 'Seules les images sont acceptées', 'INVALID_FILE_TYPE');
  }
  if (typeof size !== 'number' || !(size > 0) || size > MAX_PHOTO_SIZE) {
    throw new AppError(400, 'Image trop lourde (10 Mo maximum)', 'INVALID_FILE_SIZE');
  }
  return ext;
}

export const photoService = {
  async getByAlbum(albumId: string, viewerMemberId?: string | null): Promise<Photo[]> {
    await albumService.getById(albumId, viewerMemberId);

    const { data, error } = await supabase
      .from('photos')
      .select('*')
      .eq('album_id', albumId)
      .order('created_at', { ascending: false });

    if (error) throw new AppError(500, error.message, 'DB_ERROR');
    return data ?? [];
  },

  async createUploadUrl(
    albumId: string,
    member: FamilyMember,
    contentType: unknown,
    size: unknown,
  ): Promise<{ path: string; token: string }> {
    await albumService.getById(albumId, member.id);
    const ext = assertPhotoFile(contentType, size);

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUploadUrl(`${albumId}/${uuidv4()}.${ext}`);

    if (error) throw new AppError(500, error.message, 'STORAGE_ERROR');
    return { path: data.path, token: data.token };
  },

  /** Enregistre une photo déjà envoyée dans Storage via l'URL signée. */
  async upload(
    albumId: string,
    storagePath: unknown,
    member: FamilyMember,
    caption?: unknown,
  ): Promise<Photo> {
    const album = await albumService.getById(albumId, member.id);

    const prefix = `${albumId}/`;
    if (
      typeof storagePath !== 'string' ||
      !storagePath.startsWith(prefix) ||
      !PHOTO_FILE_NAME.test(storagePath.slice(prefix.length))
    ) {
      throw new AppError(400, 'Chemin de fichier invalide', 'INVALID_PATH');
    }

    // Avant tout contrôle qui supprime : ne jamais toucher à une photo déjà enregistrée.
    const { data: existing, error: existingError } = await supabase
      .from('photos')
      .select('id')
      .eq('storage_path', storagePath)
      .limit(1);
    if (existingError) throw new AppError(500, existingError.message, 'DB_ERROR');
    if (existing?.length) {
      throw new AppError(409, 'Photo déjà enregistrée', 'ALREADY_REGISTERED');
    }

    // Taille et type réels, lus dans Storage (pas ce que dit le client).
    const { data: info, error: infoError } = await supabase.storage.from(BUCKET).info(storagePath);
    if (infoError) throw new AppError(400, 'Fichier envoyé introuvable', 'UPLOAD_NOT_FOUND');
    try {
      const ext = assertPhotoFile(info.contentType, info.size);
      if (!storagePath.endsWith(`.${ext}`)) {
        throw new AppError(400, 'Type de fichier inattendu', 'INVALID_FILE_TYPE');
      }
    } catch (err) {
      await supabase.storage.from(BUCKET).remove([storagePath]);
      throw err;
    }

    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);

    const { data, error } = await supabase
      .from('photos')
      .insert({
        album_id: albumId,
        storage_path: storagePath,
        url: urlData.publicUrl,
        caption: typeof caption === 'string' ? caption : undefined,
        uploaded_by: member.id,
      })
      .select()
      .single();

    if (error) throw new AppError(500, error.message, 'DB_ERROR');

    // Mettre à jour la cover de l'album si absente
    if (!album.cover_url) {
      await albumService.update(albumId, { cover_url: urlData.publicUrl });
    }

    return data;
  },

  async delete(id: string, member: FamilyMember): Promise<void> {
    const { data: photo, error: fetchError } = await supabase
      .from('photos')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !photo) throw new AppError(404, 'Photo introuvable', 'NOT_FOUND');

    const album = await albumService.getById(photo.album_id, member.id);
    if (!canDeletePhoto(photo, album, member)) {
      throw new AppError(403, 'Vous ne pouvez pas supprimer cette photo', 'FORBIDDEN');
    }

    await supabase.storage.from(BUCKET).remove([photo.storage_path]);

    const { error } = await supabase.from('photos').delete().eq('id', id);
    if (error) throw new AppError(500, error.message, 'DB_ERROR');

    if (album.cover_url === photo.url) {
      const { data: remaining } = await supabase
        .from('photos')
        .select('url')
        .eq('album_id', photo.album_id)
        .order('created_at', { ascending: false })
        .limit(1);

      await albumService.update(photo.album_id, {
        cover_url: remaining?.[0]?.url ?? null,
      });
    }
  },
};
