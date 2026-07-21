import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface InventoryDurationResult {
  daysOfInventory: number;
  finalInventoryValue: number;
  averageDailySales: number;
}

@Injectable()
export class InventoryDurationCalculator {
  private readonly logger = new Logger(InventoryDurationCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula la Duración del Inventario
   * Fórmula: (Inventario Final / Ventas Promedio) * 30 días
   */
  async calculate(
    companyId: string,
    endDate: Date,
  ): Promise<InventoryDurationResult> {
    this.logger.log(`Calculating Inventory Duration for company ${companyId}`);

    const startDate = new Date(endDate);
    startDate.setMonth(startDate.getMonth() - 1); // Último mes para el promedio

    // Ventas del último mes
    const sales = await this.prisma.sale.aggregate({
      _sum: { totalCost: true },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    // Inventario final a la fecha de corte
    const inventoryMovements = await this.prisma.inventoryMovement.findMany({
      where: {
        companyId,
        movementDate: { lte: endDate },
      },
      select: { quantity: true, unitCost: true, movementType: true },
    });

    let finalInventoryValue = 0;
    for (const mov of inventoryMovements) {
      const val = toNumber(mov.quantity) * toNumber(mov.unitCost);
      if (mov.movementType === 'IN' || mov.movementType === 'PURCHASE') {
        finalInventoryValue += val;
      } else {
        finalInventoryValue -= val;
      }
    }

    const totalSalesMonth = toNumber(sales._sum.totalCost);
    const averageDailySales = totalSalesMonth / 30;
    const daysOfInventory = safeDivide(finalInventoryValue, averageDailySales);

    return {
      daysOfInventory: roundTo(daysOfInventory),
      finalInventoryValue,
      averageDailySales: roundTo(averageDailySales),
    };
  }
}
