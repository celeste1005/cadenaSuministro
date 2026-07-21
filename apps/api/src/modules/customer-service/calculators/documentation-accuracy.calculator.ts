import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage } from '../../../common/utils';

export interface DocumentationAccuracyResult {
  accuracyPercentage: number;
  docsOkOrders: number;
  totalOrders: number;
}

@Injectable()
export class DocumentationAccuracyCalculator {
  private readonly logger = new Logger(DocumentationAccuracyCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calidad de la Documentación
   * Fórmula: (Facturas sin Errores / Total Facturas Generadas) * 100
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<DocumentationAccuracyResult> {
    this.logger.log(`Calculating Documentation Accuracy for company ${companyId}`);

    const totalOrders = await this.prisma.dispatch.count({
      where: {
        companyId,
        dispatchDate: dateRange(startDate, endDate),
        dispatchStatus: 'delivered',
      },
    });

    const docsOkOrders = await this.prisma.dispatch.count({
      where: {
        companyId,
        dispatchDate: dateRange(startDate, endDate),
        dispatchStatus: 'delivered',
        documentationOk: true,
      },
    });

    const accuracyPercentage = safePercentage(docsOkOrders, totalOrders);

    return {
      accuracyPercentage,
      docsOkOrders,
      totalOrders,
    };
  }
}
