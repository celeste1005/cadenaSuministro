import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { dateRange, roundTo, safeDivide, toNumber } from '../../../common/utils';

export interface MerchandiseRotationResult {
  rotationRate: number;
  totalSalesValue: number;
  averageInventoryValue: number;
}

@Injectable()
export class MerchandiseRotationCalculator {
  private readonly logger = new Logger(MerchandiseRotationCalculator.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Calcula la Rotación de Mercancía
   * Fórmula: (Ventas Acumuladas / Inventario Promedio)
   */
  async calculate(
    companyId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<MerchandiseRotationResult> {
    this.logger.log(`Calculating Merchandise Rotation for company ${companyId}`);

    // Ventas acumuladas en el periodo (a costo)
    const sales = await this.prisma.sale.aggregate({
      _sum: { totalCost: true },
      where: {
        companyId,
        saleDate: dateRange(startDate, endDate),
      },
    });

    // Inventario promedio (Simplificado: (Inv Inicial + Inv Final) / 2)
    // Para una implementación real, se promediarían los cierres mensuales.
    const inventoryMovements = await this.prisma.inventoryMovement.findMany({
      where: {
        companyId,
        movementDate: { lte: endDate },
      },
      select: { quantity: true, unitCost: true, movementType: true },
    });

    // Cálculo simplificado del valor actual del inventario
    let totalInventoryValue = 0;
    for (const mov of inventoryMovements) {
      const val = toNumber(mov.quantity) * toNumber(mov.unitCost);
      if (mov.movementType === 'IN' || mov.movementType === 'PURCHASE') {
        totalInventoryValue += val;
      } else {
        totalInventoryValue -= val;
      }
    }

    const totalSalesValue = toNumber(sales._sum.totalCost);
    const averageInventoryValue = totalInventoryValue; // Simplificación
    const rotationRate = safeDivide(totalSalesValue, averageInventoryValue);

    return {
      rotationRate: roundTo(rotationRate),
      totalSalesValue,
      averageInventoryValue,
    };
  }
}
