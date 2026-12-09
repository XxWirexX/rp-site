import {
  buildSheetSchema,
  CHARACTER_STATUS_LABELS,
  CHARACTER_STATUSES,
  createCharacterSchema,
  isEditableDraft,
  type Character,
  type CharacterStatus,
  type SheetField,
  type SheetTemplate,
} from '@kataru/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../auth/api';
import { Field, inputClass } from '../auth/Field';
import { createCharacter, submitCharacter, updateCharacter } from '../universe/api';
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

type Action = 'save' | 'submit';

/** Formate l'heure d'un enregistrement automatique. */
const time = (d: Date) => d.toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' });

/**
 * Formulaire de création / modification d'un perso. Les champs de la fiche
 * sont générés depuis le modèle de l'univers, et validés avec le même schéma
 * que l'API (buildSheetSchema) avant l'envoi.
 *
 * Selon l'état de la candidature :
 * - nouveau perso : créé en brouillon, la fiche peut rester incomplète ;
 * - brouillon : enregistré automatiquement, puis « Soumettre au staff » ;
 * - perso validé (joueur) : la nouvelle fiche est *proposée* au staff ;
 * - staff : enregistre directement.
 */
export function CharacterForm({
  template,
  character,
  isStaff,
  isOwner,
  onDone,
  onCancel,
}: {
  template: SheetTemplate;
  character?: Character;
  isStaff: boolean;
  /** Seul le joueur du perso le soumet (le staff ne soumet pas à sa place). */
  isOwner: boolean;
  onDone: (c: Character) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(character?.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(character?.avatarUrl ?? '');
  const [color, setColor] = useState(character?.color ?? '#d97706');
  const [status, setStatus] = useState<CharacterStatus>(character?.status ?? 'active');
  // Sur un perso validé, le joueur repart de sa proposition en attente s'il en a une.
  const [sheet, setSheet] = useState<Record<string, unknown>>(character?.pendingSheet ?? character?.sheet ?? {});
  const [errors, setErrors] = useState<Errors>({});
  const [autosavedAt, setAutosavedAt] = useState<Date | null>(null);
  const [message, setMessage] = useState('');

  const draft = !character || isEditableDraft(character.reviewStatus);
  const proposing = !!character && character.reviewStatus === 'approved' && !isStaff;
  // Un brouillon peut être incomplet ; une fiche validée doit rester complète.
  const requireAll = !draft;

  /** Valide côté navigateur ; renvoie les données propres ou les erreurs par champ. */
  function check(strict: boolean) {
    const base = createCharacterSchema.safeParse({ name, avatarUrl: avatarUrl || null, color, sheet });
    const sheetCheck = buildSheetSchema(template, { requireAll: strict }).safeParse(sheet);
    if (base.success && sheetCheck.success) return { data: { ...base.data, sheet: sheetCheck.data } } as const;
    const fieldErrors: Errors = base.success ? {} : base.error.flatten().fieldErrors;
    if (!sheetCheck.success) {
      for (const issue of sheetCheck.error.issues) {
        const key = `sheet.${String(issue.path[0])}`;
        fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
      }
    }
    return { errors: fieldErrors } as const;
  }

  const save = useMutation({
    mutationFn: async (action: Action) => {
      const result = check(requireAll || action === 'submit');
      if (result.errors) throw new ApiError(400, 'Certains champs sont à corriger', result.errors);
      const input = result.data;
      if (!character) return createCharacter(input);
      const saved = await updateCharacter(character.id, character.reviewStatus === 'approved' ? { ...input, status } : input);
      return action === 'submit' ? submitCharacter(character.id, message || undefined) : saved;
    },
    onMutate: () => setErrors({}),
    onSuccess: (c) => {
      void queryClient.invalidateQueries({ queryKey: ['characters'] });
      onDone(c);
    },
    onError: (e) => e instanceof ApiError && setErrors(e.fieldErrors),
  });

  // Brouillon automatique : une seconde après la dernière frappe, on enregistre
  // en silence (si la saisie est valide, même incomplète).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!character || !draft) return;
    const timer = setTimeout(() => {
      const result = check(false);
      if (result.errors) return;
      updateCharacter(character.id, result.data)
        .then(() => {
          setAutosavedAt(new Date());
          void queryClient.invalidateQueries({ queryKey: ['characters'] });
        })
        .catch(() => {});
    }, 1000);
    return () => clearTimeout(timer);
    // check lit les mêmes états que ceux listés ici
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, avatarUrl, color, sheet]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate('save');
  }

  // Le joueur ne peut ni déclarer son perso mort ni le ramener : c'est le staff.
  const statuses = isStaff
    ? CHARACTER_STATUSES
    : character?.status === 'dead'
      ? (['dead'] as const)
      : CHARACTER_STATUSES.filter((s) => s !== 'dead');

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {proposing && (
        <p className="rounded border border-sky-900 bg-sky-950/40 p-3 text-sm text-sky-200">
          Ton perso est validé : les changements de fiche seront <strong>proposés au staff</strong> et ne
          s’appliqueront qu’après validation. Nom, avatar, couleur et statut changent tout de suite.
        </p>
      )}
      {!character && (
        <p className="text-sm text-stone-400">
          Le perso est créé en brouillon : tu peux remplir la fiche en plusieurs fois, elle s’enregistre toute seule.
          Les champs marqués * ne sont exigés qu’au moment de la soumettre au staff.
        </p>
      )}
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
      {character?.reviewStatus === 'approved' && (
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

      {character && draft && isOwner && (
        <Field label="Un mot pour le staff (facultatif, envoyé avec la soumission)">
          <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} className={inputClass} />
        </Field>
      )}

      {save.isError && <p className="text-sm text-red-400">{save.error.message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {character && draft && isOwner && (
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => save.mutate('submit')}
            className="rounded bg-amber-600 px-4 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
          >
            Soumettre au staff
          </button>
        )}
        <button
          disabled={save.isPending}
          className={
            character && draft
              ? 'rounded border border-stone-700 px-4 py-2 hover:border-stone-500 disabled:opacity-50'
              : 'rounded bg-amber-600 px-4 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50'
          }
        >
          {!character ? 'Créer le brouillon' : draft ? 'Enregistrer le brouillon' : proposing ? 'Proposer les modifications' : 'Enregistrer'}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 text-stone-400 hover:text-stone-200">
          {character && draft ? 'Fermer' : 'Annuler'}
        </button>
        {autosavedAt && <span className="text-xs text-stone-500">Brouillon enregistré à {time(autosavedAt)}</span>}
      </div>
    </form>
  );
}
