import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface CostPerDriverResult {
  costPerDriver: number;
  totalTransportCost: number;
  totalDrivers: number;
}

@Injectable()
export class CostPerDriverCalculator {
  private readonly logger = new Logger(CostPerDriverCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Costo Operativo por Conductor
   * Fórmula: (Costo Transporte / Número Conductores)
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<CostPerDriverResult> {
    this.logger.log(`Calculating Cost per Driver for company ${companyId}`);

    const transportCosts = await this.prisma.transportCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
      },
    });

    const totalDrivers = await this.prisma.employee.count({
      where: {
        companyId,
        department: 'TRANSPORT',
        isActive: true,
      },
    });

    const totalTransportCost = toNumber(transportCosts._sum.amount);
    const costPerDriver = safeDivide(totalTransportCost, totalDrivers);

    return {
      costPerDriver: roundTo(costPerDriver),
      totalTransportCost,
      totalDrivers,
    };
  }
}
