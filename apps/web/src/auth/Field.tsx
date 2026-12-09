import type { ReactNode } from 'react';

export const inputClass =
  'w-full rounded border border-stone-700 bg-stone-900 px-3 py-2 outline-none focus:border-amber-500';

export function Field({ label, errors, children }: { label: string; errors?: string[]; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-stone-300">{label}</span>
      {children}
      {errors?.map((e) => (
        <span key={e} className="block text-red-400">
          {e}
        </span>
      ))}
    </label>
  );
}
