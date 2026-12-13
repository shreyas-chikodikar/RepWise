export function localDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function offsetDay(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

export function weekOf(date: Date) {
  const mondayOffset = (date.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => offsetDay(date, index - mondayOffset));
}
