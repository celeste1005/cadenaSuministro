import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface StoredUnitCostResult {
  costPerUnit: number;
  totalWarehousingCost: number;
  totalUnitsStored: number;
}

@Injectable()
export class StoredUnitCostCalculator {
  private readonly logger = new Logger(StoredUnitCostCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Costo de Almacenamiento por Unidad
   * Fórmula: (Costo Bodegaje / Unidades Almacenadas)
   */
  async calculate(
    warehouseId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<StoredUnitCostResult> {
    this.logger.log(`Calculating Stored Unit Cost for warehouse ${warehouseId}`);

    const costs = await this.prisma.operationalCost.aggregate({
      _sum: { amount: true },
      where: {
        warehouseId,
        costDate: dateRange(startDate, endDate),
        costType: 'WAREHOUSING',
      },
    });

    // Unidades almacenadas (promedio o total en periodo)
    const movements = await this.prisma.inventoryMovement.aggregate({
      _sum: { quantity: true },
      where: {
        warehouseId,
        movementDate: dateRange(startDate, endDate),
        movementType: 'IN',
      },
    });

    const totalWarehousingCost = toNumber(costs._sum.amount);
    const totalUnitsStored = toNumber(movements._sum.quantity);
    const costPerUnit = safeDivide(totalWarehousingCost, totalUnitsStored);

    return {
      costPerUnit: roundTo(costPerUnit),
      totalWarehousingCost,
      totalUnitsStored,
    };
  }
}
