import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage, toNumber } from '../../../common/utils';

export interface LogisticsCostVsProfitResult {
  logisticsCostVsProfitPercentage: number;
  totalLogisticsCost: number;
  grossProfit: number;
}

@Injectable()
export class LogisticsCostVsProfitCalculator {
  private readonly logger = new Logger(LogisticsCostVsProfitCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Costo Logístico vs Utilidad Bruta
   * Fórmula: (Costos Logísticos Totales / Utilidad Bruta) * 100
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<LogisticsCostVsProfitResult> {
    this.logger.log(`Calculating Logistics Cost vs Profit for company ${companyId}`);

    const logisticsCosts = await this.prisma.operationalCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
      },
    });

    const salesData = await this.prisma.sale.aggregate({
      _sum: { totalAmount: true, totalCost: true },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    const totalLogisticsCost = toNumber(logisticsCosts._sum.amount);
    const grossProfit = toNumber(salesData._sum.totalAmount) - toNumber(salesData._sum.totalCost);
    const logisticsCostVsProfitPercentage = safePercentage(totalLogisticsCost, grossProfit);

    return {
      logisticsCostVsProfitPercentage,
      totalLogisticsCost,
      grossProfit,
    };
  }
}
