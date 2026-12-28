import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

const QUESTION_TTL_MS = 10 * 60 * 1000;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
// Le clair est complété à un multiple de cette taille : la longueur du jeton ne trahit pas la réponse.
const PAD_BLOCK = 512;

// Clé dérivée de la clé service-role : pas de nouvelle variable d'environnement.
const encryptionKey = createHmac('sha256', env.supabaseServiceKey).update('quiz-question').digest();

export interface QuizAnswer {
  correctOptionId: string;
  correctLabel: string;
  explanation?: string;
}

/** Chiffre la réponse (AES-256-GCM) : l'identifiant de question se suffit à lui-même. */
export function sealQuizAnswer(answer: QuizAnswer): string {
  const json = Buffer.from(JSON.stringify({ ...answer, expiresAt: Date.now() + QUESTION_TTL_MS }));
  const plain = Buffer.alloc(Math.ceil(json.length / PAD_BLOCK) * PAD_BLOCK, ' ');
  json.copy(plain);

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv, { authTagLength: TAG_LENGTH });
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

/** `null` si le jeton est mal formé, altéré ou expiré. */
export function openQuizAnswer(token: unknown): QuizAnswer | null {
  if (typeof token !== 'string') return null;
  try {
    const raw = Buffer.from(token, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey, raw.subarray(0, IV_LENGTH), {
      authTagLength: TAG_LENGTH,
    });
    decipher.setAuthTag(raw.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH));
    const plain = Buffer.concat([
      decipher.update(raw.subarray(IV_LENGTH + TAG_LENGTH)),
      decipher.final(),
    ]);
    const { expiresAt, ...answer } = JSON.parse(plain.toString()) as QuizAnswer & { expiresAt: number };
    return expiresAt > Date.now() ? answer : null;
  } catch {
    return null;
  }
}
