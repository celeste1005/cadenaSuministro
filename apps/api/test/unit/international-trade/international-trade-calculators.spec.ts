import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { InternationalTradeUnitCostCalculator } from '../../../src/modules/international-trade/calculators/international-trade-unit-cost.calculator';

const START = new Date('2024-01-01');
const END = new Date('2024-01-31');

const prismaMock = {
  operationalCost: { aggregate: jest.fn() },
  inventoryMovement: { aggregate: jest.fn() },
};

async function build<T>(provider: new (...args: never[]) => T): Promise<T> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [provider, { provide: PrismaService, useValue: prismaMock }],
  }).compile();
  return module.get<T>(provider);
}

afterEach(() => jest.clearAllMocks());

describe('InternationalTradeUnitCostCalculator', () => {
  it('debería calcular el costo unitario de importación', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 50000 } });
    prismaMock.inventoryMovement.aggregate.mockResolvedValue({ _sum: { quantity: 1000 } });

    const calc = await build(InternationalTradeUnitCostCalculator);
    const result = await calc.calculate('c1', START, END, 'IMPORT');

    expect(result.totalOperationCost).toBe(50000);
    expect(result.totalUnits).toBe(1000);
    expect(result.unitCost).toBe(50);
  });

  it('debería mapear EXPORT a movimientos de tipo SALE', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    prismaMock.inventoryMovement.aggregate.mockResolvedValue({ _sum: { quantity: 0 } });

    const calc = await build(InternationalTradeUnitCostCalculator);
    await calc.calculate('c1', START, END, 'EXPORT');

    expect(prismaMock.operationalCost.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ costType: 'EXPORT' }) }),
    );
    expect(prismaMock.inventoryMovement.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ movementType: 'SALE' }) }),
    );
  });

  it('debería retornar 0 cuando no hay unidades', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 50000 } });
    prismaMock.inventoryMovement.aggregate.mockResolvedValue({ _sum: { quantity: 0 } });

    const calc = await build(InternationalTradeUnitCostCalculator);
    const result = await calc.calculate('c1', START, END, 'IMPORT');

    expect(result.unitCost).toBe(0);
  });
});
