/** Finish-to-start link: `card` should not start before `on` ends. */
export type Dependency = { card: string; on: string };

/** True when adding `card` → `on` would close a loop: `on` already depends on `card`. */
export function createsCycle(deps: Dependency[], card: string, on: string) {
  if (card === on) return true;
  const seen = new Set<string>();
  const stack = [on];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === card) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const d of deps) if (d.card === id) stack.push(d.on);
  }
  return false;
}
