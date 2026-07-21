import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  dateRange,
  roundTo,
  safePercentage,
  toNumber,
} from '../../../common/utils';

export interface InventoryAccuracyResult {
  accuracyPercentage: number;
  totalDifference: number;
  totalInventoryValue: number;
  message?: string;
}

@Injectable()
export class InventoryAccuracyCalculator {
  private readonly logger = new Logger(InventoryAccuracyCalculator.name);

  constructor(
    private prisma: PrismaService,
  ) {}

  /**
   * Calcula el indicador de Exactitud en Inventarios
   * Fórmula del PDF: (Valor diferencia / Valor total inventario) * 100
   */
  async calculate(companyId: string, startDate: Date, endDate: Date): Promise<InventoryAccuracyResult> {
    this.logger.log(`Calculating Inventory Accuracy KPI for company ${companyId} from ${startDate} to ${endDate}`);

    // Prisma aggregate for sums
    const records = await this.prisma.physicalInventory.findMany({
      where: {
        companyId,
        inventoryDate: dateRange(startDate, endDate),
      },
      include: {
        product: true,
      },
    });

    let totalDifference = 0;
    let totalInventoryValue = 0;

    for (const record of records) {
      totalDifference += Math.abs(toNumber(record.differenceValue));
      totalInventoryValue += toNumber(record.theoreticalQuantity) * toNumber(record.product.unitCost);
    }

    if (totalInventoryValue === 0) {
      return {
        accuracyPercentage: 0,
        totalDifference: 0,
        totalInventoryValue: 0,
        message: 'No se encontraron datos de inventario para el período seleccionado.',
      };
    }

    const accuracyPercentage = safePercentage(totalDifference, totalInventoryValue);

    return {
      accuracyPercentage,
      totalDifference,
      totalInventoryValue,
    };
  }

  /**
   * Obtiene series de tiempo para gráficos
   */
  async getTimeSeries(startDate: Date, endDate: Date): Promise<any[]> {
    const records = await this.prisma.physicalInventory.findMany({
      where: {
        inventoryDate: dateRange(startDate, endDate),
      },
      include: {
        product: true,
      },
      orderBy: {
        inventoryDate: 'asc',
      },
    });

    // Group by month manually since Prisma aggregate by date parts is limited
    const grouped = records.reduce((acc, record) => {
      const month = record.inventoryDate.getMonth() + 1;
      if (!acc[month]) {
        acc[month] = { totalDifference: 0, totalInventoryValue: 0 };
      }
      acc[month].totalDifference += Math.abs(toNumber(record.differenceValue));
      acc[month].totalInventoryValue += toNumber(record.theoreticalQuantity) * toNumber(record.product.unitCost);
      return acc;
    }, {} as Record<number, { totalDifference: number; totalInventoryValue: number }>);

    return Object.entries(grouped).map(([month, data]) => {
      return {
        month: parseInt(month),
        accuracyPercentage: safePercentage(data.totalDifference, data.totalInventoryValue),
        totalDifference: data.totalDifference,
        totalInventoryValue: data.totalInventoryValue,
      };
    });
  }
}
