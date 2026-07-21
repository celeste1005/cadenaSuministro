import { Test, TestingModule } from '@nestjs/testing';
import { InventoryAccuracyCalculator } from '../../../src/modules/inventory-production/calculators/inventory-accuracy.calculator';
import { PrismaService } from '../../../src/prisma/prisma.service';

describe('InventoryAccuracyCalculator', () => {
  let calculator: InventoryAccuracyCalculator;
  const findMany = jest.fn();

  const prismaMock = {
    physicalInventory: { findMany },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventoryAccuracyCalculator,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    calculator = module.get<InventoryAccuracyCalculator>(InventoryAccuracyCalculator);
  });

  afterEach(() => jest.clearAllMocks());

  describe('calculate', () => {
    it('debería calcular el porcentaje de exactitud correctamente', async () => {
      findMany.mockResolvedValue([
        { differenceValue: 4000, theoreticalQuantity: 60, product: { unitCost: 1000 } },
        { differenceValue: 3000, theoreticalQuantity: 40, product: { unitCost: 1000 } },
      ]);

      const result = await calculator.calculate(
        'company-1',
        new Date('2024-01-01'),
        new Date('2024-01-31'),
      );

      // totalDifference = 7000, totalInventoryValue = 100000 => 7%
      expect(result.accuracyPercentage).toBe(7);
      expect(result.totalDifference).toBe(7000);
      expect(result.totalInventoryValue).toBe(100000);
    });

    it('debería usar el valor absoluto de las diferencias', async () => {
      findMany.mockResolvedValue([
        { differenceValue: -5000, theoreticalQuantity: 100, product: { unitCost: 1000 } },
      ]);

      const result = await calculator.calculate('company-1', new Date(), new Date());

      expect(result.totalDifference).toBe(5000);
      expect(result.accuracyPercentage).toBe(5);
    });

    it('debería retornar 0% cuando no hay diferencia', async () => {
      findMany.mockResolvedValue([
        { differenceValue: 0, theoreticalQuantity: 100, product: { unitCost: 1000 } },
      ]);

      const result = await calculator.calculate('company-1', new Date(), new Date());

      expect(result.accuracyPercentage).toBe(0);
      expect(result.totalDifference).toBe(0);
    });

    it('debería manejar valores nulos de differenceValue y unitCost', async () => {
      findMany.mockResolvedValue([
        { differenceValue: null, theoreticalQuantity: 10, product: { unitCost: null } },
      ]);

      const result = await calculator.calculate('company-1', new Date(), new Date());

      // totalInventoryValue = 0 => rama sin datos
      expect(result.accuracyPercentage).toBe(0);
      expect(result.message).toContain('No se encontraron datos');
    });

    it('debería retornar un mensaje cuando no hay datos de inventario', async () => {
      findMany.mockResolvedValue([]);

      const result = await calculator.calculate('company-1', new Date(), new Date());

      expect(result.accuracyPercentage).toBe(0);
      expect(result.totalDifference).toBe(0);
      expect(result.totalInventoryValue).toBe(0);
      expect(result.message).toContain('No se encontraron datos');
    });

    it('debería filtrar por compañía y rango de fechas', async () => {
      findMany.mockResolvedValue([]);
      const start = new Date('2024-01-01');
      const end = new Date('2024-01-31');

      await calculator.calculate('company-42', start, end);

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-42',
            inventoryDate: { gte: start, lte: end },
          }),
        }),
      );
    });
  });

  describe('getTimeSeries', () => {
    it('debería agrupar los resultados por mes', async () => {
      findMany.mockResolvedValue([
        { inventoryDate: new Date('2024-01-15'), differenceValue: 7000, theoreticalQuantity: 100, product: { unitCost: 1000 } },
        { inventoryDate: new Date('2024-02-15'), differenceValue: 5000, theoreticalQuantity: 135, product: { unitCost: 1000 } },
        { inventoryDate: new Date('2024-03-15'), differenceValue: 6000, theoreticalQuantity: 110, product: { unitCost: 1000 } },
      ]);

      const result = await calculator.getTimeSeries(
        new Date('2024-01-01'),
        new Date('2024-03-31'),
      );

      expect(result).toHaveLength(3);
      expect(result[0]).toMatchObject({ month: 1, accuracyPercentage: 7 });
      expect(result[1]).toMatchObject({ month: 2, accuracyPercentage: 3.7 });
      expect(result[2]).toMatchObject({ month: 3, accuracyPercentage: 5.45 });
    });

    it('debería acumular varios registros del mismo mes', async () => {
      findMany.mockResolvedValue([
        { inventoryDate: new Date('2024-01-10'), differenceValue: 3000, theoreticalQuantity: 50, product: { unitCost: 1000 } },
        { inventoryDate: new Date('2024-01-20'), differenceValue: 4000, theoreticalQuantity: 50, product: { unitCost: 1000 } },
      ]);

      const result = await calculator.getTimeSeries(new Date(), new Date());

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ month: 1, totalDifference: 7000, totalInventoryValue: 100000, accuracyPercentage: 7 });
    });

    it('debería retornar una lista vacía si no hay registros', async () => {
      findMany.mockResolvedValue([]);

      const result = await calculator.getTimeSeries(new Date(), new Date());

      expect(result).toEqual([]);
    });
  });
});
