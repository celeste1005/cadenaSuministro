import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  dateRange,
  eachMonth,
  MONTH_LABELS_ES,
  safePercentage,
} from '../../../common/utils';

export interface PerfectDeliveriesResult {
  perfectDeliveriesPercentage: number;
  totalOrders: number;
  perfectOrders: number;
  onTimeOrders: number;
  completeOrders: number;
  docsOkOrders: number;
}

@Injectable()
export class PerfectDeliveriesCalculator {
  private readonly logger = new Logger(PerfectDeliveriesCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el indicador de Entregas Perfectas
   * Fórmula: (Pedidos Entregados Perfectamente / Total Pedidos Entregados) * 100
   * Un pedido es perfecto si: A tiempo AND Completo AND Documentación OK
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<PerfectDeliveriesResult> {
    this.logger.log(`Calculating Perfect Deliveries KPI for company ${companyId} from ${startDate} to ${endDate}`);

    const whereBase = {
      companyId,
      dispatchDate: dateRange(startDate, endDate),
      dispatchStatus: 'delivered',
    };

    const totalOrders = await this.prisma.dispatch.count({
      where: whereBase as any,
    });

    const perfectOrders = await this.prisma.dispatch.count({
      where: {
        ...whereBase,
        deliveredOnTime: true,
        deliveredComplete: true,
        documentationOk: true,
      } as any,
    });

    // Sub-indicadores para el desglose
    const onTimeOrders = await this.prisma.dispatch.count({
      where: {
        ...whereBase,
        deliveredOnTime: true,
      } as any,
    });

    const completeOrders = await this.prisma.dispatch.count({
      where: {
        ...whereBase,
        deliveredComplete: true,
      } as any,
    });

    const docsOkOrders = await this.prisma.dispatch.count({
      where: {
        ...whereBase,
        documentationOk: true,
      } as any,
    });

    const perfectDeliveriesPercentage = safePercentage(perfectOrders, totalOrders);

    return {
      perfectDeliveriesPercentage,
      totalOrders,
      perfectOrders,
      onTimeOrders,
      completeOrders,
      docsOkOrders,
    };
  }

  async getMonthlyData(companyId: string, year: number): Promise<any[]> {
    const results = [];

    for (const { monthStart, monthEnd } of eachMonth(new Date(year, 0, 1), new Date(year, 11, 31))) {
      const stats = await this.calculate(companyId, monthStart, monthEnd);

      results.push({
        month: MONTH_LABELS_ES[monthStart.getMonth()],
        value: stats.perfectDeliveriesPercentage,
        total: stats.totalOrders,
        perfect: stats.perfectOrders,
      });
    }

    return results;
  }
}
