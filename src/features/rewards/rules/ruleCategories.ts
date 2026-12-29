import { categoriesForDirection, categoryLabel, subsForDirection } from '@/lib/categoryList';
import type { CategoryDef } from '@/lib/categoryList.types';

/** The fixed categories a rule can name: every money-out category in order, each followed by its money-out sub-categories. */
function ruleCategoryOptions(list: readonly CategoryDef[]): { value: string; label: string }[] {
  return categoriesForDirection(list, 'OUT').flatMap((c) => [
    { value: c.key, label: c.name },
    ...subsForDirection(c, 'OUT').map((s) => ({ value: s.key, label: categoryLabel(c.name, s.name) })),
  ]);
}

/** The options, plus any picked key the list no longer offers (labelled by the key), so it shows and survives a save. */
export function ruleCategoryOptionsWith(list: readonly CategoryDef[], picked: readonly string[]) {
  const options = ruleCategoryOptions(list);
  const known = new Set(options.map((o) => o.value));
  return [...options, ...picked.filter((k) => !known.has(k)).map((k) => ({ value: k, label: k }))];
}

/** A key's name ("Food", "Food · Delivery"), or the key itself when the list doesn't have it. */
export function ruleCategoryName(list: readonly CategoryDef[], key: string): string {
  return ruleCategoryOptions(list).find((o) => o.value === key)?.label ?? key;
}
