import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface TransportComparativeResult {
  ownCostPerUnit: number;
  thirdPartyCostPerUnit: number;
  efficiencyRatio: number;
}

@Injectable()
export class TransportComparativeCalculator {
  private readonly logger = new Logger(TransportComparativeCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Comparativo de Transporte (Propio vs 3PL)
   * Fórmula: (Costo Propio por Unidad / Costo 3PL por Unidad)
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<TransportComparativeResult> {
    this.logger.log(`Calculating Transport Comparative for company ${companyId}`);

    // Costos propios
    const ownCosts = await this.prisma.transportCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
      },
    });

    // Unidades transportadas propias
    const ownUnits = await this.prisma.dispatchLine.aggregate({
      _sum: { quantityDispatched: true },
      where: {
        dispatch: {
          companyId,
          dispatchDate: dateRange(startDate, endDate),
        },
      },
    });

    // Costos 3PL
    const thirdPartyCosts = await this.prisma.transportCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
      },
    });

    // Unidades transportadas 3PL
    const thirdPartyUnits = await this.prisma.dispatchLine.aggregate({
      _sum: { quantityDispatched: true },
      where: {
        dispatch: {
          companyId,
          dispatchDate: dateRange(startDate, endDate),
        },
      },
    });

    const ownTotalCost = toNumber(ownCosts._sum.amount);
    const ownTotalUnits = toNumber(ownUnits._sum.quantityDispatched);
    const ownCostPerUnit = safeDivide(ownTotalCost, ownTotalUnits);

    const thirdPartyTotalCost = toNumber(thirdPartyCosts._sum.amount);
    const thirdPartyTotalUnits = toNumber(thirdPartyUnits._sum.quantityDispatched);
    const thirdPartyCostPerUnit = safeDivide(thirdPartyTotalCost, thirdPartyTotalUnits);

    const efficiencyRatio = safeDivide(ownCostPerUnit, thirdPartyCostPerUnit);

    return {
      ownCostPerUnit: roundTo(ownCostPerUnit),
      thirdPartyCostPerUnit: roundTo(thirdPartyCostPerUnit),
      efficiencyRatio: roundTo(efficiencyRatio),
    };
  }
}
