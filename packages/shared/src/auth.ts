import { z } from 'zod';

/**
 * Contrats des routes /api/auth et /api/users.
 * Le front valide ses formulaires avec ces schémas, l'API valide les requêtes
 * avec les mêmes : une seule source de vérité.
 */

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Au moins 3 caractères')
  .max(32, '32 caractères maximum')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Lettres, chiffres, _ et - uniquement');

export const passwordSchema = z
  .string()
  .min(8, 'Au moins 8 caractères')
  .max(256, '256 caractères maximum');

export const timezoneSchema = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('fr', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Fuseau horaire inconnu' },
);

export const registerSchema = z.object({
  email: z.email('Email invalide').trim().toLowerCase(),
  password: passwordSchema,
  username: usernameSchema,
  displayName: z.string().trim().min(1).max(64).optional(),
  timezone: timezoneSchema.optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.email('Email invalide').trim().toLowerCase(),
  password: z.string().min(1).max(256),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** PATCH /api/users/me : tous les champs sont facultatifs, on n'envoie que ce qui change. */
export const updateProfileSchema = z
  .object({
    username: usernameSchema,
    displayName: z.string().trim().min(1).max(64),
    avatarUrl: z.url({ protocol: /^https$/ }).max(2048).nullable(),
    timezone: timezoneSchema,
  })
  .partial();
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Le profil tel que l'API le renvoie (jamais le hash du mot de passe). */
export const meSchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  timezone: z.string(),
  hasPassword: z.boolean(),
  linkedProviders: z.array(z.enum(['discord'])),
  createdAt: z.string(),
});
export type Me = z.infer<typeof meSchema>;
