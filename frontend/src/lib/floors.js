// Назви поверхів: -1 → «Підвал», 0 → «Цоколь», 2 → «2 поверх»
export function floorName(f) {
  if (f < 0) return f === -1 ? "Підвал" : `Підвал ${-f}`;
  if (f === 0) return "Цоколь";
  return `${f} поверх`;
}

export const floorShort = (f) => (f < 0 ? `П${f === -1 ? "" : -f}` : f === 0 ? "Ц" : String(f));

export const FLOOR_OPTIONS = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
