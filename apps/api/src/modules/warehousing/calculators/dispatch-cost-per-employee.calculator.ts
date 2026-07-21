import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface DispatchCostPerEmployeeResult {
  costPerEmployee: number;
  totalOperationalCost: number;
  totalEmployees: number;
}

@Injectable()
export class DispatchCostPerEmployeeCalculator {
  private readonly logger = new Logger(DispatchCostPerEmployeeCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula el Costo de Despacho por Empleado
   * Fórmula: (Costo Operativo Bodega / Total Empleados Bodega)
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<DispatchCostPerEmployeeResult> {
    this.logger.log(`Calculating Dispatch Cost per Employee for company ${companyId}`);

    const costs = await this.prisma.operationalCost.aggregate({
      _sum: { amount: true },
      where: {
        companyId,
        costDate: dateRange(startDate, endDate),
        costType: 'WAREHOUSE_OPS',
      },
    });

    const totalEmployees = await this.prisma.employee.count({
      where: {
        companyId,
        department: 'WAREHOUSE',
        isActive: true,
      },
    });

    const totalOperationalCost = toNumber(costs._sum.amount);
    const costPerEmployee = safeDivide(totalOperationalCost, totalEmployees);

    return {
      costPerEmployee: roundTo(costPerEmployee),
      totalOperationalCost,
      totalEmployees,
    };
  }
}
