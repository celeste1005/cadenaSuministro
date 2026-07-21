import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage, toNumber } from '../../../common/utils';

export interface PurchaseVolumeResult {
  volumePercentage: number;
  totalPurchases: number;
  totalSales: number;
}

@Injectable()
export class PurchaseVolumeCalculator {
  private readonly logger = new Logger(PurchaseVolumeCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Volumen de Compra
   * Fórmula: (Valor Compras / Valor Ventas Totales) * 100
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<PurchaseVolumeResult> {
    this.logger.log(`Calculating Purchase Volume for company ${companyId}`);

    const purchases = await this.prisma.purchaseOrder.aggregate({
      _sum: { totalAmount: true },
      where: {
        companyId,
        orderDate: dateRange(startDate, endDate),
        status: 'approved',
      },
    });

    const sales = await this.prisma.sale.aggregate({
      _sum: { totalAmount: true },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    const totalPurchases = toNumber(purchases._sum.totalAmount);
    const totalSales = toNumber(sales._sum.totalAmount);
    const volumePercentage = safePercentage(totalPurchases, totalSales);

    return {
      volumePercentage,
      totalPurchases,
      totalSales,
    };
  }
}
