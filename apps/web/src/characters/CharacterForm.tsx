import {
  buildSheetSchema,
  CHARACTER_STATUS_LABELS,
  CHARACTER_STATUSES,
  createCharacterSchema,
  type Character,
  type CharacterStatus,
  type SheetField,
  type SheetTemplate,
} from '@kataru/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/api';
import { Field, inputClass } from '../auth/Field';
import { createCharacter, updateCharacter } from '../universe/api';
import { bySection } from './SheetView';

type Errors = Record<string, string[] | undefined>;

/** Un champ de fiche, rendu selon son type. */
function SheetInput({ field, value, onChange }: { field: SheetField; value: unknown; onChange: (v: unknown) => void }) {
  switch (field.type) {
    case 'text':
    case 'image':
      return <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} className={inputClass} />;
    case 'longtext':
      return <textarea rows={5} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} className={inputClass} />;
    case 'number':
      return (
        <input
          type="number"
          step={field.integer ? 1 : 'any'}
          min={field.min}
          max={field.max}
          value={value === undefined ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
          className={inputClass}
        />
      );
    case 'boolean':
      return <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4" />;
    case 'select':
      if (field.multiple) {
        const selected = new Set((value as string[]) ?? []);
        return (
          <div className="flex flex-wrap gap-3">
            {field.options.map((o) => (
              <label key={o} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={selected.has(o)}
                  onChange={(e) => onChange(field.options.filter((x) => (x === o ? e.target.checked : selected.has(x))))}
                />
                {o}
              </label>
            ))}
          </div>
        );
      }
      return (
        <select value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} className={inputClass}>
          <option value="">—</option>
          {field.options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
  }
}

/**
 * Formulaire de création / modification d'un perso. Les champs de la fiche
 * sont générés depuis le modèle de l'univers, et validés avec le même schéma
 * que l'API (buildSheetSchema) avant l'envoi.
 */
export function CharacterForm({
  template,
  character,
  isStaff,
  onDone,
  onCancel,
}: {
  template: SheetTemplate;
  character?: Character;
  isStaff: boolean;
  onDone: (c: Character) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(character?.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(character?.avatarUrl ?? '');
  const [color, setColor] = useState(character?.color ?? '#d97706');
  const [status, setStatus] = useState<CharacterStatus>(character?.status ?? 'active');
  const [sheet, setSheet] = useState<Record<string, unknown>>(character?.sheet ?? {});
  const [errors, setErrors] = useState<Errors>({});

  const save = useMutation({
    mutationFn: async () => {
      const base = createCharacterSchema.safeParse({ name, avatarUrl: avatarUrl || null, color, sheet });
      const sheetCheck = buildSheetSchema(template).safeParse(sheet);
      if (!base.success || !sheetCheck.success) {
        const fieldErrors: Errors = base.success ? {} : base.error.flatten().fieldErrors;
        if (!sheetCheck.success) {
          for (const issue of sheetCheck.error.issues) {
            const key = `sheet.${String(issue.path[0])}`;
            fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
          }
        }
        throw new ApiError(400, 'Certains champs sont à corriger', fieldErrors);
      }
      const input = { ...base.data, sheet: sheetCheck.data };
      return character ? updateCharacter(character.id, { ...input, status }) : createCharacter(input);
    },
    onMutate: () => setErrors({}),
    onSuccess: onDone,
    onError: (e) => e instanceof ApiError && setErrors(e.fieldErrors),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  // Le joueur ne peut ni déclarer son perso mort ni le ramener : c'est le staff.
  const statuses = isStaff
    ? CHARACTER_STATUSES
    : character?.status === 'dead'
      ? (['dead'] as const)
      : CHARACTER_STATUSES.filter((s) => s !== 'dead');

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Field label="Nom du perso" errors={errors.name}>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Couleur" errors={errors.color}>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-16 rounded bg-stone-900" />
        </Field>
      </div>
      <Field label="URL de l'avatar (https)" errors={errors.avatarUrl}>
        <input value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} className={inputClass} />
      </Field>
      {character && (
        <Field label="Statut" errors={errors.status}>
          <select value={status} onChange={(e) => setStatus(e.target.value as CharacterStatus)} className={inputClass}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {CHARACTER_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
      )}

      {bySection(template.fields).map(([section, fields]) => (
        <fieldset key={section} className="space-y-3">
          {section && <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400">{section}</legend>}
          {fields.map((f) => (
            <Field
              key={f.key}
              label={`${f.label}${f.required ? ' *' : ''}${f.visibility === 'secret' ? ' (secret)' : ''}`}
              errors={errors[`sheet.${f.key}`]}
            >
              <SheetInput field={f} value={sheet[f.key]} onChange={(v) => setSheet((s) => ({ ...s, [f.key]: v }))} />
              {f.help && <span className="block text-xs text-stone-500">{f.help}</span>}
            </Field>
          ))}
        </fieldset>
      ))}

      {save.isError && <p className="text-sm text-red-400">{save.error.message}</p>}
      <div className="flex gap-3">
        <button
          disabled={save.isPending}
          className="rounded bg-amber-600 px-4 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
        >
          {character ? 'Enregistrer' : 'Créer le perso'}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 text-stone-400 hover:text-stone-200">
          Annuler
        </button>
      </div>
    </form>
  );
}
