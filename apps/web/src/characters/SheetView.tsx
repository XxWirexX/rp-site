import { type Character, type SheetField, type SheetTemplate, type SheetValue } from '@kataru/shared';

/** Regroupe les champs par section, dans l'ordre du modèle. */
export function bySection<T extends Pick<SheetField, 'section'>>(fields: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const f of fields) {
    const key = f.section ?? '';
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups];
}

function display(field: SheetField, value: SheetValue) {
  if (field.type === 'image') return <img src={String(value)} alt={field.label} className="max-h-64 rounded" />;
  if (field.type === 'boolean') return value ? 'Oui' : 'Non';
  if (Array.isArray(value)) return value.join(', ');
  return <span className="whitespace-pre-wrap">{String(value)}</span>;
}

/** La fiche d'un perso, générée depuis le modèle de l'univers. */
export function SheetView({ template, character }: { template: SheetTemplate; character: Character }) {
  // Les champs secrets ne sont dans la fiche que pour le joueur du perso et le staff.
  const shown = template.fields.filter((f) => character.sheet[f.key] !== undefined);
  if (shown.length === 0) return <p className="text-sm text-stone-500">Fiche vide.</p>;
  return (
    <div className="space-y-4">
      {bySection(shown).map(([section, fields]) => (
        <section key={section} className="space-y-2">
          {section && <h3 className="text-sm font-semibold uppercase tracking-wide text-stone-400">{section}</h3>}
          <dl className="space-y-2">
            {fields.map((f) => (
              <div key={f.key}>
                <dt className="text-sm text-stone-400">
                  {f.label}
                  {f.visibility === 'secret' && <span className="ml-2 text-xs text-amber-500">secret</span>}
                </dt>
                <dd>{display(f, character.sheet[f.key]!)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
