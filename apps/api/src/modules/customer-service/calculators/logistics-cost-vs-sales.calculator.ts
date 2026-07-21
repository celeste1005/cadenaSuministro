import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage, toNumber } from '../../../common/utils';

export interface LogisticsCostVsSalesResult {
  logisticsCostPercentage: number;
  totalLogisticsCost: number;
  totalSales: number;
}

@Injectable()
export class LogisticsCostVsSalesCalculator {
  private readonly logger = new Logger(LogisticsCostVsSalesCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Costo Logístico vs Ventas
   * Fórmula: (Costos Logísticos Totales / Ventas Totales) * 100
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<LogisticsCostVsSalesResult> {
    this.logger.log(`Calculating Logistics Cost vs Sales for company ${companyId}`);

    const logisticsCosts = await this.prisma.operationalCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
        // Incluye todos los costos logísticos (Transporte, Bodega, etc.)
      },
    });

    const sales = await this.prisma.sale.aggregate({
      _sum: { totalAmount: true },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    const totalLogisticsCost = toNumber(logisticsCosts._sum.amount);
    const totalSales = toNumber(sales._sum.totalAmount);
    const logisticsCostPercentage = safePercentage(totalLogisticsCost, totalSales);

    return {
      logisticsCostPercentage,
      totalLogisticsCost,
      totalSales,
    };
  }
}
