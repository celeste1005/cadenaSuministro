import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  dateRange,
  eachMonth,
  MONTH_LABELS_ES,
  safePercentage,
  toNumber,
} from '../../../common/utils';

export interface CapacityUtilizationResult {
  utilizationPercentage: number;
  capacityUsed: number;
  capacityAvailable: number;
  period: string;
}

@Injectable()
export class CapacityUtilizationCalculator {
  private readonly logger = new Logger(CapacityUtilizationCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el indicador de Capacidad de Producción Utilizada
   * Fórmula: (Capacidad Utilizada / Capacidad Disponible) * 100
   */
  async calculate(
    machineId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<CapacityUtilizationResult> {
    this.logger.log(`Calculating Capacity Utilization for machine ${machineId}`);

    const machine = await this.prisma.machine.findUnique({
      where: { id: machineId },
      select: { name: true, maxCapacity: true },
    });

    if (!machine) {
      throw new Error('Machine not found');
    }

    const production = await this.prisma.productionRecord.aggregate({
      _sum: {
        quantityProduced: true,
      },
      where: {
        machineId,
        productionDate: dateRange(startDate, endDate),
      },
    });

    const capacityUsed = toNumber(production._sum.quantityProduced);
    const capacityAvailable = toNumber(machine.maxCapacity);
    const utilizationPercentage = safePercentage(capacityUsed, capacityAvailable);

    return {
      utilizationPercentage,
      capacityUsed,
      capacityAvailable,
      period: `${startDate.toISOString().slice(0,10)} to ${endDate.toISOString().slice(0,10)}`,
    };
  }

  async getMonthlyData(machineId: string, year: number): Promise<any[]> {
    const results = [];

    for (const { monthStart, monthEnd } of eachMonth(new Date(year, 0, 1), new Date(year, 11, 31))) {
      const month = MONTH_LABELS_ES[monthStart.getMonth()];
      try {
        const stats = await this.calculate(machineId, monthStart, monthEnd);
        results.push({
          month,
          value: stats.utilizationPercentage,
          capacityUsed: stats.capacityUsed,
          capacityAvailable: stats.capacityAvailable,
        });
      } catch (error) {
        results.push({
          month,
          value: 0,
          capacityUsed: 0,
          capacityAvailable: 0,
        });
      }
    }

    return results;
  }
}
