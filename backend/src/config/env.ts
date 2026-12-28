import dotenv from 'dotenv';

dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Variable d'environnement manquante : ${key}`);
  }
  return value;
}

/** URL publique de l'appli : APP_URL, sinon les URL fournies par Vercel. */
function resolveAppUrl(): string {
  const { APP_URL, VERCEL_ENV, VERCEL_BRANCH_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  if (APP_URL) return APP_URL;
  if (VERCEL_ENV === 'preview' && VERCEL_BRANCH_URL) return `https://${VERCEL_BRANCH_URL}`;
  if (VERCEL_PROJECT_PRODUCTION_URL) return `https://${VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'http://localhost:5173';
}

export const env = {
  port: parseInt(process.env.PORT ?? '3001', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  // Sur Vercel, VITE_SUPABASE_URL (déjà définie pour le front) suffit.
  supabaseUrl: process.env.SUPABASE_URL || requireEnv('VITE_SUPABASE_URL'),
  supabaseServiceKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  adminSecret: process.env.ADMIN_SECRET ?? '',
  appUrl: resolveAppUrl(),
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  emailFrom: process.env.EMAIL_FROM ?? 'Famille Arbey <onboarding@resend.dev>',
};
