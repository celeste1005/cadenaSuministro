import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, safePercentage, toNumber } from '../../../common/utils';

export interface MachinePerformanceResult {
  performancePercentage: number;
  realProduction: number;
  standardCapacity: number;
  period: string;
}

@Injectable()
export class MachinePerformanceCalculator {
  private readonly logger = new Logger(MachinePerformanceCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Rendimiento de Máquinas
   * Fórmula: (Producción Real / Capacidad Estándar) * 100
   */
  async calculate(
    machineId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<MachinePerformanceResult> {
    this.logger.log(`Calculating Machine Performance for machine ${machineId}`);

    const machine = await this.prisma.machine.findUnique({
      where: { id: machineId },
      select: { name: true, efficiencyRate: true, maxCapacity: true },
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

    const realProduction = toNumber(production._sum.quantityProduced);
    // Capacidad estándar = Capacidad Máxima * Tasa de Eficiencia (ajustada por tiempo del periodo si fuera necesario)
    // Para simplificar, usamos la capacidad máxima configurada.
    const standardCapacity = toNumber(machine.maxCapacity);
    const performancePercentage = safePercentage(realProduction, standardCapacity);

    return {
      performancePercentage,
      realProduction,
      standardCapacity,
      period: `${startDate.toISOString().slice(0,10)} to ${endDate.toISOString().slice(0,10)}`,
    };
  }
}
