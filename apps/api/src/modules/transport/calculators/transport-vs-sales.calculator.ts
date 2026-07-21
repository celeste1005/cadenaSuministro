import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  dateRange,
  eachMonth,
  MONTH_LABELS_ES,
  safePercentage,
  toNumber,
} from '../../../common/utils';

@Injectable()
export class TransportVsSalesCalculator {
  private readonly logger = new Logger(TransportVsSalesCalculator.name);

  constructor(
    private prisma: PrismaService,
  ) {}

  /**
   * Calcula el indicador de Costo de Transporte vs Venta
   * Fórmula del PDF: (Costo del transporte / Valor ventas totales) * 100
   */
  async calculate(companyId: string, year: number): Promise<any> {
    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year, 11, 31);

    const transportCosts = await this.prisma.transportCost.aggregate({
      _sum: {
        amount: true,
      },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
      },
    });

    const sales = await this.prisma.sale.aggregate({
      _sum: {
        totalAmount: true,
      },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    const totalTransportCost = toNumber(transportCosts._sum.amount);
    const totalSales = toNumber(sales._sum.totalAmount);
    const percentage = safePercentage(totalTransportCost, totalSales);

    return {
      totalTransportCost,
      totalSales,
      percentage,
    };
  }

  async getMonthlyData(companyId: string, year: number): Promise<any[]> {
    const results = [];
    const months = eachMonth(new Date(year, 0, 1), new Date(year, 11, 31));

    for (let i = 0; i < months.length; i++) {
      const { monthStart, monthEnd } = months[i];

      const tc = await this.prisma.transportCost.aggregate({
        _sum: {
          amount: true,
        },
        where: {
          companyId,
          costDate: dateRange(monthStart, monthEnd),
        },
      });

      const s = await this.prisma.sale.aggregate({
        _sum: {
          totalAmount: true,
        },
        where: {
          companyId,
          saleDate: dateRange(monthStart, monthEnd),
        },
      });

      const transportCost = toNumber(tc._sum.amount);
      const totalSales = toNumber(s._sum.totalAmount);

      results.push({
        month: MONTH_LABELS_ES[monthStart.getMonth()],
        transportCost,
        totalSales,
        percentage: safePercentage(transportCost, totalSales),
      });
    }

    return results;
  }
}
