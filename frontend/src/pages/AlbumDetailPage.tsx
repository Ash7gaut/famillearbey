import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ImagePlus } from 'lucide-react';
import { memberFullName } from '../components/profile/memberUtils';
import { useAlbumStore } from '../stores/albumStore';
import { AlbumLightbox } from '../components/albums/AlbumLightbox';
import { AlbumMenu } from '../components/albums/AlbumMenu';
import { AlbumVisibilityBadge } from '../components/albums/AlbumVisibilityBadge';
import { PhotoGrid } from '../components/albums/PhotoGrid';
import { useAlbumUpload } from '../components/albums/useAlbumUpload';
import { albumDate } from '../components/albums/albumUtils';
import { BackLink } from '../components/ui/BackLink';
import { ErrorMessage } from '../components/ui/ErrorMessage';

export function AlbumDetailPage() {
  const { id } = useParams<{ id: string }>();
  // La clé remet à zéro l'état local (envoi, visionneuse) quand on change d'album.
  return id ? <AlbumDetail key={id} id={id} /> : null;
}

function AlbumDetail({ id }: { id: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    currentAlbum,
    photos: storePhotos,
    detailError,
    fetchAlbumDetail,
    refreshPhotos,
    deleteAlbum,
    deletePhoto,
  } = useAlbumStore();
  const { progress, failed, upload } = useAlbumUpload(id);
  const [deletingAlbum, setDeletingAlbum] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);

  // Rien de l'album précédent ne s'affiche.
  const album = currentAlbum?.id === id ? currentAlbum : null;
  const photos = album ? storePhotos : [];

  useEffect(() => {
    void fetchAlbumDetail(id);
  }, [id, fetchAlbumDetail]);

  // Visionneuse : la photo ouverte est dans l'URL, le bouton Retour la ferme.
  const photoParam = searchParams.get('photo');
  const lastShown = useRef<{ id: string; index: number } | null>(null);
  const closing = useRef(false);
  const foundIndex = photos.findIndex((photo) => photo.id === photoParam);
  // Photo supprimée pendant qu'elle est affichée : on montre sa voisine.
  const activeIndex =
    foundIndex !== -1
      ? foundIndex
      : photoParam && lastShown.current?.id === photoParam
        ? Math.min(lastShown.current.index, photos.length - 1)
        : -1;
  const isOpen = activeIndex !== -1;

  const openPhoto = (photoId: string) =>
    setSearchParams({ photo: photoId }, { state: { fromGrid: true } });

  const selectPhoto = (photoId: string) =>
    setSearchParams({ photo: photoId }, { replace: true, state: location.state });

  const closeViewer = () => {
    if (closing.current) return;
    closing.current = true;
    if ((location.state as { fromGrid?: boolean } | null)?.fromGrid) navigate(-1);
    else setSearchParams({}, { replace: true });
  };

  useEffect(() => {
    closing.current = false;
  }, [photoParam]);

  useEffect(() => {
    if (!album || !photoParam) return;
    if (foundIndex !== -1) {
      lastShown.current = { id: photoParam, index: foundIndex };
    } else if (activeIndex !== -1) {
      selectPhoto(photos[activeIndex].id);
    } else if (lastShown.current?.id === photoParam) {
      closeViewer();
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [album, photoParam, foundIndex, activeIndex]);

  // À la fermeture : focus rendu à la vignette, et derniers commentaires rafraîchis.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !isOpen) {
      document
        .querySelector<HTMLElement>(`[data-testid="photo-open-button-${lastShown.current?.id}"]`)
        ?.focus();
      void refreshPhotos(id);
    }
    wasOpen.current = isOpen;
  }, [isOpen, id, refreshPhotos]);

  const handleDeleteAlbum = async () => {
    if (!album) return;
    if (!confirm(`Supprimer l'album « ${album.title} » et toutes ses photos ? Cette action est irréversible.`)) return;

    setDeletingAlbum(true);
    try {
      await deleteAlbum(id);
      navigate('/albums');
    } catch (err) {
      setDeletingAlbum(false);
      alert((err as Error).message);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!confirm('Supprimer cette photo ?')) return;
    setDeletingPhoto(true);
    try {
      await deletePhoto(photoId);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setDeletingPhoto(false);
    }
  };

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    void upload(files);
  };

  const backLink = <BackLink to="/albums" label="Albums" className="!mb-0 min-h-[44px]" data-testid="album-detail-back-link" />;

  if (!album) {
    return (
      <div className="space-y-4" data-testid="album-detail-page">
        {backLink}
        {detailError ? (
          <ErrorMessage message={detailError} onRetry={() => void fetchAlbumDetail(id)} />
        ) : (
          <div className="motion-safe:animate-pulse" data-testid="album-detail-loading-spinner" role="status" aria-label="Chargement de l'album">
            <div className="h-8 w-2/3 rounded bg-cream-300/70" />
            <div className="mt-4 grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-1.5 lg:grid-cols-5">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="aspect-square bg-cream-300/70" />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const uploadButton = (testId: string) => (
    <button
      type="button"
      onClick={() => fileInputRef.current?.click()}
      disabled={progress !== null}
      className="btn-primary min-h-[44px] w-full sm:w-auto"
      data-testid={testId}
    >
      <ImagePlus className="h-4 w-4" aria-hidden />
      Ajouter des photos
    </button>
  );

  return (
    <div className="space-y-4" data-testid="album-detail-page">
      {isOpen && (
        <AlbumLightbox
          photos={photos}
          index={activeIndex}
          deleting={deletingPhoto}
          onClose={closeViewer}
          onSelect={selectPhoto}
          onDelete={(photoId) => void handleDeletePhoto(photoId)}
        />
      )}

      <div>
        {backLink}
        <div className="flex items-start justify-between gap-3">
          <h1 className="page-title min-w-0 break-words" data-testid="album-detail-title">{album.title}</h1>
          {album.can_manage && <AlbumMenu onDelete={() => void handleDeleteAlbum()} deleting={deletingAlbum} />}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500" data-testid="album-detail-meta">
          <span>{albumDate(album).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          {album.creator && (
            <span data-testid="album-creator-line">
              · par{' '}
              <Link
                to={`/profil/${album.creator.id}`}
                data-testid={`album-creator-link-${album.creator.id}`}
                className="focus-ring rounded font-medium text-ink-700 underline underline-offset-2"
              >
                {memberFullName(album.creator)}
              </Link>
            </span>
          )}
          <span data-testid="album-detail-photo-count">· {photos.length} photo{photos.length > 1 ? 's' : ''}</span>
          <AlbumVisibilityBadge visibility={album.visibility} />
        </div>
        {album.description && (
          <p className="mt-2 break-words text-sm text-ink-600" data-testid="album-detail-description">{album.description}</p>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFiles}
        className="hidden"
        data-testid="album-photo-upload-input"
      />
      {photos.length > 0 && uploadButton('album-photo-upload-button')}

      {progress && (
        <div data-testid="album-upload-progress" aria-live="polite">
          <p className="mb-1 text-sm font-medium text-ink-700">Envoi {progress.current} / {progress.total}</p>
          <div className="h-2 overflow-hidden rounded-full bg-cream-300">
            <div
              className="h-full rounded-full bg-warm-600 motion-safe:transition-all"
              style={{ width: `${((progress.current - 1) / progress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {failed.length > 0 && !progress && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-red-600 dark:text-red-400" role="alert" data-testid="album-photo-upload-error">
            {failed.length > 1 ? `${failed.length} photos n'ont pas pu être envoyées` : "1 photo n'a pas pu être envoyée"} (10 Mo maximum par image).
          </p>
          <button type="button" onClick={() => void upload(failed)} className="btn-secondary min-h-[44px]" data-testid="album-upload-retry-button">
            Réessayer
          </button>
        </div>
      )}

      {photos.length === 0 ? (
        <div className="card py-12 text-center" data-testid="album-photos-empty">
          <p className="mb-4 text-ink-600">Cet album attend sa première photo.</p>
          {uploadButton('album-photo-upload-button')}
        </div>
      ) : (
        <PhotoGrid photos={photos} onOpen={openPhoto} />
      )}
    </div>
  );
}
