import { z } from 'zod';

/**
 * Modèle de fiche : la liste des champs qu'un univers demande pour chaque perso.
 * Le MJ le définit, les valeurs des persos sont stockées en JSONB et validées
 * à partir de ce modèle (voir buildSheetSchema). Ajouter un attribut ne demande
 * donc aucune migration de base.
 */

export const SHEET_FIELD_TYPES = ['text', 'longtext', 'number', 'select', 'boolean', 'image'] as const;
export type SheetFieldType = (typeof SHEET_FIELD_TYPES)[number];

export const SHEET_FIELD_TYPE_LABELS: Record<SheetFieldType, string> = {
  text: 'Texte court',
  longtext: 'Texte long',
  number: 'Nombre',
  select: 'Liste à choix',
  boolean: 'Oui / non',
  image: 'Image (URL)',
};

/** Clé technique d'un champ : c'est elle qui sert de nom de propriété dans le JSONB. */
export const fieldKeySchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z][a-z0-9_]*$/, 'Minuscules, chiffres et _ uniquement, en commençant par une lettre');

const fieldBase = {
  key: fieldKeySchema,
  label: z.string().trim().min(1, 'Nom requis').max(80),
  help: z.string().trim().max(300).optional(),
  required: z.boolean().default(false),
  /** public : tout le monde voit ; secret : seulement le joueur du perso et le staff. */
  visibility: z.enum(['public', 'secret']).default('public'),
  /** Regroupement libre à l'affichage (« Identité », « Capacités »…). */
  section: z.string().trim().max(60).optional(),
};

export const sheetFieldSchema = z.discriminatedUnion('type', [
  z.object({ ...fieldBase, type: z.literal('text'), maxLength: z.int().min(1).max(500).optional() }),
  z.object({ ...fieldBase, type: z.literal('longtext'), maxLength: z.int().min(1).max(50_000).optional() }),
  z.object({
    ...fieldBase,
    type: z.literal('number'),
    min: z.number().optional(),
    max: z.number().optional(),
    integer: z.boolean().default(true),
  }),
  z.object({
    ...fieldBase,
    type: z.literal('select'),
    options: z.array(z.string().trim().min(1).max(80)).min(1, 'Au moins un choix').max(100),
    multiple: z.boolean().default(false),
  }),
  z.object({ ...fieldBase, type: z.literal('boolean') }),
  z.object({ ...fieldBase, type: z.literal('image') }),
]);
export type SheetField = z.infer<typeof sheetFieldSchema>;

export const sheetTemplateSchema = z
  .object({ fields: z.array(sheetFieldSchema).max(100) })
  .superRefine((t, ctx) => {
    const seen = new Set<string>();
    t.fields.forEach((f, i) => {
      if (seen.has(f.key)) {
        ctx.addIssue({ code: 'custom', path: ['fields', i, 'key'], message: `Clé « ${f.key} » en double` });
      }
      seen.add(f.key);
      if (f.type === 'number' && f.min !== undefined && f.max !== undefined && f.min > f.max) {
        ctx.addIssue({ code: 'custom', path: ['fields', i, 'max'], message: 'Le maximum est inférieur au minimum' });
      }
      if (f.type === 'select' && new Set(f.options).size !== f.options.length) {
        ctx.addIssue({ code: 'custom', path: ['fields', i, 'options'], message: 'Choix en double' });
      }
    });
  });
export type SheetTemplate = z.infer<typeof sheetTemplateSchema>;

/** Une valeur de fiche, telle que stockée dans le JSONB. */
export type SheetValue = string | number | boolean | string[];
export type SheetValues = Record<string, SheetValue>;

const httpsUrl = z.url({ protocol: /^https$/, message: 'URL https attendue' }).max(2048);

function fieldValueSchema(field: SheetField): z.ZodType<SheetValue> {
  switch (field.type) {
    case 'text':
    case 'longtext': {
      const max = field.maxLength ?? (field.type === 'text' ? 200 : 20_000);
      return z.string().trim().max(max, `${max} caractères maximum`);
    }
    case 'number': {
      let s = field.integer ? z.int('Nombre entier attendu') : z.number('Nombre attendu');
      if (field.min !== undefined) s = s.min(field.min, `Minimum ${field.min}`);
      if (field.max !== undefined) s = s.max(field.max, `Maximum ${field.max}`);
      return s;
    }
    case 'select': {
      const option = z.enum(field.options as [string, ...string[]], 'Choix inconnu');
      return field.multiple ? z.array(option).refine((a) => new Set(a).size === a.length, 'Choix en double') : option;
    }
    case 'boolean':
      return z.boolean();
    case 'image':
      return httpsUrl;
  }
}

function isEmpty(v: unknown) {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

/**
 * Construit, à partir du modèle, le schéma Zod qui valide les valeurs d'une fiche.
 * Le même code tourne dans le formulaire (front) et dans l'API (back).
 *
 * - Les valeurs vides sont retirées (un champ vide = absent du JSONB).
 * - Les clés qui ne sont pas dans le modèle sont ignorées.
 * - `requireAll: false` permet d'enregistrer un brouillon incomplet.
 */
export function buildSheetSchema(template: SheetTemplate, { requireAll = true } = {}) {
  return z.record(z.string(), z.unknown()).transform((input, ctx) => {
    const out: SheetValues = {};
    for (const field of template.fields) {
      const raw = input[field.key];
      if (isEmpty(raw)) {
        if (field.required && requireAll) {
          ctx.addIssue({ code: 'custom', path: [field.key], message: 'Champ requis' });
        }
        continue;
      }
      const parsed = fieldValueSchema(field).safeParse(raw);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          ctx.addIssue({ code: 'custom', path: [field.key, ...issue.path], message: issue.message });
        }
        continue;
      }
      if (!isEmpty(parsed.data)) out[field.key] = parsed.data;
    }
    return out;
  });
}

/**
 * La fiche telle que la voit quelqu'un qui n'est ni le joueur du perso ni staff :
 * seulement les champs publics du modèle actuel. On filtre par liste blanche,
 * pour qu'une valeur d'un champ retiré du modèle (peut-être secret) ne fuie pas.
 */
export function publicSheet(template: SheetTemplate, sheet: SheetValues): SheetValues {
  const visible = new Set(template.fields.filter((f) => f.visibility === 'public').map((f) => f.key));
  return Object.fromEntries(Object.entries(sheet).filter(([k]) => visible.has(k)));
}

/** Transforme un libellé en clé : « Âge du perso » → « age_du_perso ». */
export function fieldKeyFromLabel(label: string): string {
  const key = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[0-9_]+/, '')
    .slice(0, 40);
  return key || 'champ';
}
