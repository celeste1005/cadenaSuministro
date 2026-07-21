import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage, toNumber } from '../../../common/utils';

export interface CediCostVsSalesResult {
  cediCostVsSalesPercentage: number;
  cediOperationalCost: number;
  totalSales: number;
}

@Injectable()
export class CediCostVsSalesCalculator {
  private readonly logger = new Logger(CediCostVsSalesCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Costo de CEDI vs Ventas
   * Fórmula: (Costo Operativo CEDI / Ventas Totales) * 100
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<CediCostVsSalesResult> {
    this.logger.log(`Calculating CEDI Cost vs Sales for company ${companyId}`);

    const cediCosts = await this.prisma.operationalCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
        costType: 'WAREHOUSE_OPS', // Costo operativo del CEDI
      },
    });

    const sales = await this.prisma.sale.aggregate({
      _sum: { totalAmount: true },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    const cediOperationalCost = toNumber(cediCosts._sum.amount);
    const totalSales = toNumber(sales._sum.totalAmount);
    const cediCostVsSalesPercentage = safePercentage(cediOperationalCost, totalSales);

    return {
      cediCostVsSalesPercentage,
      cediOperationalCost,
      totalSales,
    };
  }
}
