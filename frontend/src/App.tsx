import { useEffect } from 'react';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import { RequireAuth } from './components/auth/RequireAuth';
import { Layout } from './components/layout/Layout';
import { GuestLayout } from './components/layout/GuestLayout';
import { PublicLayout } from './components/layout/PublicLayout';
import { WelcomePage } from './pages/WelcomePage';
import { TreePage } from './pages/TreePage';
import { AlbumsPage } from './pages/AlbumsPage';
import { AlbumDetailPage } from './pages/AlbumDetailPage';
import { QuizPage } from './pages/QuizPage';
import { LoginPage } from './pages/LoginPage';
import { RequestAccessPage } from './pages/RequestAccessPage';
import { AdminPage } from './pages/AdminPage';
import { MembersAdminPage } from './pages/MembersAdminPage';
import { TribusAdminPage } from './pages/TribusAdminPage';
import { SecretSantaPage } from './pages/SecretSantaPage';
import { SecretSantaNewPage } from './pages/SecretSantaNewPage';
import { SecretSantaDetailPage } from './pages/SecretSantaDetailPage';
import { SecretSantaRevealPage } from './pages/SecretSantaRevealPage';
import { SecretSantaGuestPage } from './pages/SecretSantaGuestPage';
import { GuestHubPage } from './pages/GuestHubPage';
import { ProfilePage } from './pages/ProfilePage';
import { CalendarPage } from './pages/CalendarPage';
import { GroupsPage } from './pages/GroupsPage';
import { CousinadesPage } from './pages/CousinadesPage';
import { CousinadePage } from './pages/CousinadePage';
import { useAuthStore } from './stores/authStore';

function AuthInit({ children }: { children: React.ReactNode }) {
  const init = useAuthStore((s) => s.init);
  useEffect(() => { init(); }, [init]);
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthInit>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<WelcomePage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="connexion" element={<Navigate to="/login" replace />} />
            <Route path="demande-acces" element={<RequestAccessPage />} />
          </Route>

          <Route element={<GuestLayout />}>
            <Route path="mes-invitations" element={<GuestHubPage />} />
            <Route path="secret-santa/invite/:token" element={<SecretSantaGuestPage />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route path="tree" element={<TreePage />} />
              <Route path="albums" element={<AlbumsPage />} />
              <Route path="albums/:id" element={<AlbumDetailPage />} />
              <Route path="quiz" element={<QuizPage />} />
              <Route path="cousinade" element={<CousinadesPage />} />
              <Route path="cousinade/:id" element={<CousinadePage />} />
              <Route path="cousinade/:id/:section" element={<CousinadePage />} />
              <Route path="secret-santa" element={<SecretSantaPage />} />
              <Route path="secret-santa/new" element={<SecretSantaNewPage />} />
              <Route path="secret-santa/:id" element={<SecretSantaDetailPage />} />
              <Route path="secret-santa/:id/reveal" element={<SecretSantaRevealPage />} />
              <Route path="calendrier" element={<CalendarPage />} />
              <Route path="groupes" element={<GroupsPage />} />
              {/* Ancienne Messagerie : anciens favoris / start_url PWA */}
              <Route path="messagerie/*" element={<Navigate to="/groupes" replace />} />
              <Route path="profil" element={<ProfilePage />} />
              <Route path="profil/:id" element={<ProfilePage />} />
              <Route path="admin" element={<AdminPage />} />
              <Route path="admin/membres" element={<MembersAdminPage />} />
              <Route path="admin/tribus" element={<TribusAdminPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthInit>
    </BrowserRouter>
  );
}
