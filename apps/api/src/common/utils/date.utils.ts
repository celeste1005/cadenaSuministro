/**
 * Utilidades de fechas compartidas por los calculadores de KPIs.
 *
 * Centralizan patrones repetidos: la cláusula de rango de fechas usada en los
 * `where` de Prisma, el recorrido mes a mes de un período y las etiquetas de
 * meses en español.
 */

/** Cláusula de rango de fechas para filtros `where` de Prisma. */
export interface DateRangeFilter {
  gte: Date;
  lte: Date;
}

/**
 * Construye la cláusula `{ gte, lte }` usada repetidamente en los filtros de
 * Prisma para acotar por rango de fechas.
 */
export function dateRange(startDate: Date, endDate: Date): DateRangeFilter {
  return { gte: startDate, lte: endDate };
}

/** Etiquetas cortas de meses en español (índice 0 = enero). */
export const MONTH_LABELS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

/** Límites de un mes concreto dentro de un período. */
export interface MonthBucket {
  /** Primer día del mes (00:00). */
  monthStart: Date;
  /** Último día del mes. */
  monthEnd: Date;
}

/**
 * Devuelve un bucket por cada mes comprendido entre `startDate` y `endDate`
 * (ambos inclusive), con el primer y último día de cada mes. Reemplaza los
 * bucles manuales de iteración mensual repetidos en varios calculadores.
 */
export function eachMonth(startDate: Date, endDate: Date): MonthBucket[] {
  const buckets: MonthBucket[] = [];
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  const last = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

  while (cursor <= last) {
    buckets.push({
      monthStart: new Date(cursor.getFullYear(), cursor.getMonth(), 1),
      monthEnd: new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0),
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return buckets;
}
