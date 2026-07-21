import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface CostPerSquareMeterResult {
  costPerM2: number;
  totalCost: number;
  usableArea: number;
  warehouseName: string;
}

@Injectable()
export class CostPerSquareMeterCalculator {
  private readonly logger = new Logger(CostPerSquareMeterCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Costo por Metro Cuadrado
   * Fórmula: (Costo Total Bodega / Área Total Utilizable)
   */
  async calculate(
    warehouseId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<CostPerSquareMeterResult> {
    this.logger.log(`Calculating Cost per M2 for warehouse ${warehouseId}`);

    const warehouse = await this.prisma.warehouse.findUnique({
      where: { id: warehouseId },
      select: { name: true, usableAreaM2: true },
    });

    if (!warehouse) {
      throw new Error('Warehouse not found');
    }

    const costs = await this.prisma.operationalCost.aggregate({
      _sum: {
        amount: true,
      },
      where: {
        warehouseId,
        costDate: dateRange(startDate, endDate),
      },
    });

    const totalCost = toNumber(costs._sum.amount);
    const usableArea = toNumber(warehouse.usableAreaM2);
    const costPerM2 = safeDivide(totalCost, usableArea);

    return {
      costPerM2: roundTo(costPerM2),
      totalCost,
      usableArea,
      warehouseName: warehouse.name,
    };
  }
}
