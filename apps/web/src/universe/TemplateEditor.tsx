import {
  fieldKeyFromLabel,
  SHEET_FIELD_TYPE_LABELS,
  SHEET_FIELD_TYPES,
  sheetTemplateSchema,
  type SheetField,
  type SheetFieldType,
  type SheetTemplate,
} from '@kataru/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { inputClass } from '../auth/Field';
import { updateTemplate } from './api';

/** Un champ en cours d'édition. `isNew` : sa clé suit encore son nom. */
type Draft = SheetField & { uid: number; isNew?: boolean };

let nextUid = 1;

/** Change le type d'un champ en gardant ce qui est commun à tous les types. */
function withType(f: Draft, type: SheetFieldType): Draft {
  const { uid, isNew, key, label, help, required, visibility, section } = f;
  const base = { uid, isNew, key, label, help, required, visibility, section };
  switch (type) {
    case 'number':
      return { ...base, type, integer: true };
    case 'select':
      return { ...base, type, options: f.type === 'select' ? f.options : [], multiple: false };
    default:
      return { ...base, type };
  }
}

function uniqueKey(label: string, taken: Draft[], self: number) {
  const base = fieldKeyFromLabel(label);
  const used = new Set(taken.filter((f) => f.uid !== self).map((f) => f.key));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

const optional = (v: string) => (v.trim() === '' ? undefined : v);
const optionalNumber = (v: string) => (v === '' ? undefined : Number(v));

/**
 * L'éditeur du modèle de fiche (MJ et admin) : ajouter, ordonner, typer les
 * champs que chaque perso de l'univers devra remplir.
 */
export function TemplateEditor({ template }: { template: SheetTemplate }) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState<Draft[]>(() => template.fields.map((f) => ({ ...f, uid: nextUid++ })));
  const [errors, setErrors] = useState<Record<number, string[]>>({});
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      const clean = fields.map(({ uid: _uid, isNew: _isNew, ...f }) => f);
      const parsed = sheetTemplateSchema.safeParse({ fields: clean });
      if (!parsed.success) {
        const byField: Record<number, string[]> = {};
        for (const issue of parsed.error.issues) {
          const index = typeof issue.path[1] === 'number' ? issue.path[1] : -1;
          const prop = issue.path[2] ? `${String(issue.path[2])} : ` : '';
          byField[index] = [...(byField[index] ?? []), prop + issue.message];
        }
        setErrors(byField);
        throw new Error('Certains champs sont à corriger');
      }
      return updateTemplate(parsed.data);
    },
    onMutate: () => {
      setErrors({});
      setSaved(false);
    },
    onSuccess: (view) => {
      queryClient.setQueryData(['universe'], view);
      setFields(view.universe.sheetTemplate.fields.map((f) => ({ ...f, uid: nextUid++ })));
      setSaved(true);
    },
  });

  function patch(uid: number, change: (f: Draft) => Draft) {
    setSaved(false);
    setFields((all) => all.map((f) => (f.uid === uid ? change(f) : f)));
  }

  function move(index: number, by: -1 | 1) {
    setFields((all) => {
      const next = [...all];
      const [f] = next.splice(index, 1);
      next.splice(index + by, 0, f!);
      return next;
    });
  }

  function add() {
    const uid = nextUid++;
    setFields((all) => [
      ...all,
      { uid, isNew: true, key: uniqueKey('Nouveau champ', all, uid), label: 'Nouveau champ', type: 'text', required: false, visibility: 'public' },
    ]);
  }

  return (
    <section className="space-y-4 rounded-lg border border-stone-800 p-4">
      <header>
        <h2 className="text-xl font-semibold">Modèle de fiche</h2>
        <p className="text-sm text-stone-400">
          Les champs que chaque perso de cet univers remplit (un autre univers a son propre modèle). Les fiches existantes ne sont pas effacées : un champ retiré est
          seulement masqué, un nouveau champ est vide.
        </p>
      </header>

      <ol className="space-y-3">
        {fields.map((f, i) => (
          <li key={f.uid} className="space-y-2 rounded border border-stone-800 p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto]">
              <input
                aria-label="Nom du champ"
                value={f.label}
                onChange={(e) =>
                  patch(f.uid, (d) => ({
                    ...d,
                    label: e.target.value,
                    key: d.isNew ? uniqueKey(e.target.value, fields, d.uid) : d.key,
                  }))
                }
                className={inputClass}
              />
              <select
                aria-label="Type"
                value={f.type}
                onChange={(e) => patch(f.uid, (d) => withType(d, e.target.value as SheetFieldType))}
                className={inputClass}
              >
                {SHEET_FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {SHEET_FIELD_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1 text-stone-400">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="px-2 disabled:opacity-30" title="Monter">↑</button>
                <button type="button" disabled={i === fields.length - 1} onClick={() => move(i, 1)} className="px-2 disabled:opacity-30" title="Descendre">↓</button>
                <button
                  type="button"
                  onClick={() => setFields((all) => all.filter((x) => x.uid !== f.uid))}
                  className="px-2 hover:text-red-400"
                  title="Supprimer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="font-mono text-xs text-stone-500" title="Clé technique, fixée une fois le champ enregistré">
                {f.key}
              </span>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={f.required} onChange={(e) => patch(f.uid, (d) => ({ ...d, required: e.target.checked }))} />
                Obligatoire
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={f.visibility === 'secret'}
                  onChange={(e) => patch(f.uid, (d) => ({ ...d, visibility: e.target.checked ? 'secret' : 'public' }))}
                />
                Secret (joueur et staff seulement)
              </label>
              <input
                placeholder="Section (ex. Identité)"
                value={f.section ?? ''}
                onChange={(e) => patch(f.uid, (d) => ({ ...d, section: optional(e.target.value) }))}
                className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
              />
            </div>

            {f.type === 'number' && (
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-1">
                  Min
                  <input type="number" value={f.min ?? ''} onChange={(e) => patch(f.uid, (d) => ({ ...d, min: optionalNumber(e.target.value) }))} className="w-24 rounded border border-stone-700 bg-stone-900 px-2 py-1" />
                </label>
                <label className="flex items-center gap-1">
                  Max
                  <input type="number" value={f.max ?? ''} onChange={(e) => patch(f.uid, (d) => ({ ...d, max: optionalNumber(e.target.value) }))} className="w-24 rounded border border-stone-700 bg-stone-900 px-2 py-1" />
                </label>
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={f.integer} onChange={(e) => patch(f.uid, (d) => ({ ...d, integer: e.target.checked }) as Draft)} />
                  Entier
                </label>
              </div>
            )}

            {f.type === 'select' && (
              <div className="space-y-1 text-sm">
                <textarea
                  rows={3}
                  placeholder="Un choix par ligne"
                  value={f.options.join('\n')}
                  onChange={(e) => patch(f.uid, (d) => ({ ...d, options: e.target.value.split('\n') }) as Draft)}
                  onBlur={() => patch(f.uid, (d) => (d.type === 'select' ? { ...d, options: d.options.map((o) => o.trim()).filter(Boolean) } : d))}
                  className={inputClass}
                />
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={f.multiple} onChange={(e) => patch(f.uid, (d) => ({ ...d, multiple: e.target.checked }) as Draft)} />
                  Plusieurs choix possibles
                </label>
              </div>
            )}

            <input
              placeholder="Aide affichée sous le champ (facultatif)"
              value={f.help ?? ''}
              onChange={(e) => patch(f.uid, (d) => ({ ...d, help: optional(e.target.value) }))}
              className="w-full rounded border border-stone-700 bg-stone-900 px-2 py-1 text-sm"
            />
            {errors[i]?.map((e) => (
              <p key={e} className="text-sm text-red-400">{e}</p>
            ))}
          </li>
        ))}
      </ol>

      <div className="flex items-center gap-3">
        <button type="button" onClick={add} className="rounded border border-stone-700 px-3 py-2 text-sm hover:border-stone-500">
          + Ajouter un champ
        </button>
        <button
          type="button"
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="rounded bg-amber-600 px-4 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
        >
          Enregistrer le modèle
        </button>
        {saved && <span className="text-sm text-emerald-400">Modèle enregistré.</span>}
        {save.isError && <span className="text-sm text-red-400">{save.error.message}</span>}
      </div>
    </section>
  );
}
