import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage } from '../../../common/utils';

export interface OrderQualityResult {
  qualityPercentage: number;
  ordersWithoutIssues: number;
  totalOrders: number;
}

@Injectable()
export class OrderQualityCalculator {
  private readonly logger = new Logger(OrderQualityCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula la Calidad de los Pedidos Generados
   * Fórmula: (Pedidos sin problemas / Total Pedidos) * 100
   * Se considera "sin problemas" si no tiene rechazos ni motivos de rechazo.
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<OrderQualityResult> {
    this.logger.log(`Calculating Order Quality for company ${companyId}`);

    const totalOrders = await this.prisma.purchaseOrder.count({
      where: {
        companyId,
        orderDate: dateRange(startDate, endDate),
      },
    });

    const ordersWithoutIssues = await this.prisma.purchaseOrder.count({
      where: {
        companyId,
        orderDate: dateRange(startDate, endDate),
        status: { not: 'rejected' },
        rejectionReason: null,
      },
    });

    const qualityPercentage = safePercentage(ordersWithoutIssues, totalOrders);

    return {
      qualityPercentage,
      ordersWithoutIssues,
      totalOrders,
    };
  }
}
