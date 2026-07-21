import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface DispatchedUnitCostResult {
  costPerDispatchedUnit: number;
  totalOperationalCost: number;
  totalUnitsDispatched: number;
}

@Injectable()
export class DispatchedUnitCostCalculator {
  private readonly logger = new Logger(DispatchedUnitCostCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Costo por Unidad Despachada
   * Fórmula: (Costo Operativo Bodega / Unidades Despachadas)
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<DispatchedUnitCostResult> {
    this.logger.log(`Calculating Dispatched Unit Cost for company ${companyId}`);

    const costs = await this.prisma.operationalCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
        costType: 'WAREHOUSE_OPS',
      },
    });

    const dispatches = await this.prisma.dispatchLine.aggregate({
      _sum: { quantityDispatched: true },
      where: {
        dispatch: {
          companyId,
          dispatchDate: dateRange(startDate, endDate),
          dispatchStatus: 'delivered',
        },
      },
    });

    const totalOperationalCost = toNumber(costs._sum.amount);
    const totalUnitsDispatched = toNumber(dispatches._sum.quantityDispatched);
    const costPerDispatchedUnit = safeDivide(totalOperationalCost, totalUnitsDispatched);

    return {
      costPerDispatchedUnit: roundTo(costPerDispatchedUnit),
      totalOperationalCost,
      totalUnitsDispatched,
    };
  }
}
