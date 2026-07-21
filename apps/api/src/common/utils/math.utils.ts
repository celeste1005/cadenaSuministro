/**
 * Utilidades numéricas compartidas por los calculadores de KPIs.
 *
 * Centralizan patrones que estaban duplicados en decenas de calculadores:
 * conversión segura a número, redondeo, división protegida y cálculo de
 * porcentajes evitando divisiones por cero.
 */

/**
 * Convierte un valor arbitrario (incluye `Prisma.Decimal`, `null`,
 * `undefined` o `NaN`) a `number`, devolviendo `fallback` cuando no es
 * representable. Reemplaza el patrón repetido `Number(x || 0)`.
 */
export function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * Redondea un número a la cantidad de decimales indicada (2 por defecto).
 * Reemplaza el patrón repetido `Number(x.toFixed(2))`.
 */
export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Number(value.toFixed(decimals));
}

/**
 * Divide de forma segura devolviendo `fallback` cuando el denominador no es
 * mayor que cero. Reemplaza el patrón `denominador > 0 ? num / denominador : 0`.
 */
export function safeDivide(
  numerator: number,
  denominator: number,
  fallback = 0,
): number {
  return denominator > 0 ? numerator / denominator : fallback;
}

/**
 * Calcula un porcentaje seguro `(part / total) * 100`, evitando divisiones por
 * cero y redondeando al número de decimales indicado (2 por defecto).
 */
export function safePercentage(
  part: number,
  total: number,
  decimals = 2,
): number {
  return roundTo(safeDivide(part, total) * 100, decimals);
}
