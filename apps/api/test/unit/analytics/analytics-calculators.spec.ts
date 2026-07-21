import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { InventoryUtilizationCalculator } from '../../../src/modules/analytics/calculators/utilization/inventory-utilization.calculator';
import { TransportUtilizationCalculator } from '../../../src/modules/analytics/calculators/utilization/transport-utilization.calculator';
import { WarehouseUtilizationCalculator } from '../../../src/modules/analytics/calculators/utilization/warehouse-utilization.calculator';
import { AdminProductivityCalculator } from '../../../src/modules/analytics/calculators/productivity/admin-productivity.calculator';

const START = new Date('2024-01-01');
const END = new Date('2024-01-31');

const prismaMock = {
  product: { findMany: jest.fn() },
  vehicle: { count: jest.fn() },
  warehouse: { findMany: jest.fn() },
  location: { count: jest.fn() },
  sale: { aggregate: jest.fn() },
  operationalCost: { aggregate: jest.fn() },
};

async function build<T>(provider: new (...args: never[]) => T): Promise<T> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [provider, { provide: PrismaService, useValue: prismaMock }],
  }).compile();
  return module.get<T>(provider);
}

afterEach(() => jest.clearAllMocks());

describe('InventoryUtilizationCalculator', () => {
  it('debería calcular la utilización de inventario (65% placeholder)', async () => {
    prismaMock.product.findMany.mockResolvedValue([
      { unitCost: 100, maxStock: 10 },
      { unitCost: 200, maxStock: 5 },
    ]);

    const calc = await build(InventoryUtilizationCalculator);
    const result = await calc.calculate('c1', START, END);

    // capacityValue = 2000, current = 1300 => 65%
    expect(result.total).toBe(2000);
    expect(result.used).toBe(1300);
    expect(result.percentage).toBe(65);
    expect(result.unit).toBe('currency');
  });

  it('debería retornar 0% cuando no hay capacidad', async () => {
    prismaMock.product.findMany.mockResolvedValue([]);

    const calc = await build(InventoryUtilizationCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.percentage).toBe(0);
  });
});

describe('TransportUtilizationCalculator', () => {
  it('debería calcular la utilización de transporte', async () => {
    prismaMock.vehicle.count.mockResolvedValue(10);

    const calc = await build(TransportUtilizationCalculator);
    const result = await calc.calculate('c1', START, END);

    // ambos counts usan el mismo mock => 10/10 = 100%
    expect(result.percentage).toBe(100);
    expect(result.used).toBe(10);
    expect(result.total).toBe(10);
    expect(result.unit).toBe('vehicles');
  });

  it('debería retornar 0% cuando no hay vehículos', async () => {
    prismaMock.vehicle.count.mockResolvedValue(0);

    const calc = await build(TransportUtilizationCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.percentage).toBe(0);
  });
});

describe('WarehouseUtilizationCalculator', () => {
  it('debería calcular la ocupación de locaciones', async () => {
    prismaMock.warehouse.findMany.mockResolvedValue([{ id: 'w1', usableAreaM2: 100, _count: { locations: 10 } }]);
    prismaMock.location.count.mockResolvedValueOnce(6).mockResolvedValueOnce(10);

    const calc = await build(WarehouseUtilizationCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.used).toBe(6);
    expect(result.total).toBe(10);
    expect(result.percentage).toBe(60);
  });

  it('debería retornar 0 cuando no hay bodegas', async () => {
    prismaMock.warehouse.findMany.mockResolvedValue([]);

    const calc = await build(WarehouseUtilizationCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result).toEqual({ percentage: 0, used: 0, total: 0 });
  });
});

describe('AdminProductivityCalculator', () => {
  it('debería calcular la productividad administrativa', async () => {
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 100000 } });
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 25000 } });

    const calc = await build(AdminProductivityCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.output).toBe(100000);
    expect(result.input).toBe(25000);
    expect(result.value).toBe(4);
    expect(result.unit).toBe('ratio');
  });

  it('debería retornar 0 cuando no hay gastos administrativos', async () => {
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 100000 } });
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

    const calc = await build(AdminProductivityCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.value).toBe(0);
  });
});
