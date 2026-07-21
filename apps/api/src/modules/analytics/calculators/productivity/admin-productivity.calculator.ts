import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../../common/utils';

@Injectable()
export class AdminProductivityCalculator {
  constructor(private prisma: PrismaService) {}

  /**
   * Índice de Productividad Administrativa
   * (Ventas procesadas / Gastos administrativos)
   */
  async calculate(companyId: string, startDate: Date, endDate: Date) {
    const sales = await this.prisma.sale.aggregate({
      _sum: { totalAmount: true },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate)
      }
    });

    const adminCosts = await this.prisma.operationalCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costCenter: 'ADMIN',
        costDate: dateRange(startDate, endDate)
      }
    });

    const totalSales = toNumber(sales._sum.totalAmount);
    const totalCosts = toNumber(adminCosts._sum.amount);

    const productivity = safeDivide(totalSales, totalCosts);

    return {
      value: roundTo(productivity),
      output: totalSales,
      input: totalCosts,
      unit: 'ratio'
    };
  }
}