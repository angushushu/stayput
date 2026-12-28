/** Size of each unit in its group's base unit. */
export const UNIT_GROUPS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  Length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
  Weight: { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237, st: 6.35029318 },
  Temperature: { '°C': 1, '°F': 1, K: 1 },
  Volume: { ml: 0.001, l: 1, 'tsp (US)': 0.00492892159375, 'tbsp (US)': 0.01478676478125, 'cup (US)': 0.2365882365, 'pt (US)': 0.473176473, 'gal (US)': 3.785411784, 'gal (UK)': 4.54609 },
  Area: { 'cm²': 0.0001, 'm²': 1, ha: 10_000, 'km²': 1e6, 'ft²': 0.09290304, acre: 4046.8564224, 'mi²': 2_589_988.110336 },
  Speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 1852 / 3600 },
  Data: { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 },
};

const TO_KELVIN: Readonly<Record<string, (value: number) => number>> = {
  '°C': (value) => value + 273.15, '°F': (value) => ((value - 32) * 5) / 9 + 273.15, K: (value) => value,
};
const FROM_KELVIN: Readonly<Record<string, (value: number) => number>> = {
  '°C': (value) => value - 273.15, '°F': (value) => ((value - 273.15) * 9) / 5 + 32, K: (value) => value,
};

export function convertUnit(value: number, from: string, to: string): number {
  const group = Object.values(UNIT_GROUPS).find((units) => from in units && to in units);
  if (!group) throw new RangeError('These units measure different things.');
  if (from in TO_KELVIN) return FROM_KELVIN[to]!(TO_KELVIN[from]!(value));
  return (value * group[from]!) / group[to]!;
}
