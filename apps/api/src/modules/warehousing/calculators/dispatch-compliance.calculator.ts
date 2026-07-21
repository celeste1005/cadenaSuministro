import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage } from '../../../common/utils';

export interface DispatchComplianceResult {
  compliancePercentage: number;
  ordersDispatched: number;
  ordersRequested: number;
}

@Injectable()
export class DispatchComplianceCalculator {
  private readonly logger = new Logger(DispatchComplianceCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Nivel de Cumplimiento de Despacho
   * Fórmula: (Pedidos Despachados / Pedidos Solicitados) * 100
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<DispatchComplianceResult> {
    this.logger.log(`Calculating Dispatch Compliance for company ${companyId}`);

    const ordersRequested = await this.prisma.sale.count({
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    const ordersDispatched = await this.prisma.dispatch.count({
      where: {
        companyId,
        dispatchDate: dateRange(startDate, endDate),
        dispatchStatus: { in: ['dispatched', 'delivered'] },
      },
    });

    const compliancePercentage = safePercentage(ordersDispatched, ordersRequested);

    return {
      compliancePercentage,
      ordersDispatched,
      ordersRequested,
    };
  }
}
