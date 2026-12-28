// Fonction serverless Vercel : sert l'API Express sous /api/v1.
// backend/dist est produit par le buildCommand de vercel.json (tsc dans ../backend).
let app;
let startupError;
try {
  ({ default: app } = await import('../../backend/dist/app.js'));
} catch (err) {
  // Sans ça, Vercel n'affiche qu'une page FUNCTION_INVOCATION_FAILED sans explication.
  console.error('[Démarrage API]', err);
  startupError = err;
}

export default function handler(req, res) {
  if (app) return app(req, res);

  // Seul le nom d'une variable manquante est renvoyé ; le reste est dans les logs Vercel.
  const message = startupError?.message?.startsWith("Variable d'environnement manquante")
    ? startupError.message
    : "L'API n'a pas pu démarrer (voir les logs Vercel)";
  res.statusCode = 500;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: { message, code: 'STARTUP_ERROR' } }));
}
