import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { CapacityUtilizationCalculator } from '../../../src/modules/inventory-production/calculators/capacity-utilization.calculator';
import { EconomicInventoryValueCalculator } from '../../../src/modules/inventory-production/calculators/economic-inventory-value.calculator';
import { InventoryAgingCalculator } from '../../../src/modules/inventory-production/calculators/inventory-aging.calculator';
import { InventoryDurationCalculator } from '../../../src/modules/inventory-production/calculators/inventory-duration.calculator';
import { MachinePerformanceCalculator } from '../../../src/modules/inventory-production/calculators/machine-performance.calculator';
import { MerchandiseRotationCalculator } from '../../../src/modules/inventory-production/calculators/merchandise-rotation.calculator';

const START = new Date('2024-01-01');
const END = new Date('2024-01-31');

const prismaMock = {
  machine: { findUnique: jest.fn() },
  productionRecord: { aggregate: jest.fn() },
  physicalInventory: { findMany: jest.fn() },
  product: { findMany: jest.fn() },
  sale: { aggregate: jest.fn() },
  inventoryMovement: { findMany: jest.fn() },
};

async function build<T>(provider: new (...args: never[]) => T): Promise<T> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [provider, { provide: PrismaService, useValue: prismaMock }],
  }).compile();
  return module.get<T>(provider);
}

afterEach(() => jest.clearAllMocks());

describe('CapacityUtilizationCalculator', () => {
  it('debería calcular la utilización de capacidad', async () => {
    prismaMock.machine.findUnique.mockResolvedValue({ name: 'M1', maxCapacity: 1000 });
    prismaMock.productionRecord.aggregate.mockResolvedValue({ _sum: { quantityProduced: 750 } });

    const calc = await build(CapacityUtilizationCalculator);
    const result = await calc.calculate('m1', START, END);

    expect(result.utilizationPercentage).toBe(75);
    expect(result.capacityUsed).toBe(750);
    expect(result.capacityAvailable).toBe(1000);
    expect(result.period).toContain('2024-01-01');
  });

  it('debería lanzar error si la máquina no existe', async () => {
    prismaMock.machine.findUnique.mockResolvedValue(null);

    const calc = await build(CapacityUtilizationCalculator);
    await expect(calc.calculate('m1', START, END)).rejects.toThrow('Machine not found');
  });

  it('debería retornar 0% cuando la capacidad disponible es 0', async () => {
    prismaMock.machine.findUnique.mockResolvedValue({ name: 'M1', maxCapacity: 0 });
    prismaMock.productionRecord.aggregate.mockResolvedValue({ _sum: { quantityProduced: 100 } });

    const calc = await build(CapacityUtilizationCalculator);
    const result = await calc.calculate('m1', START, END);

    expect(result.utilizationPercentage).toBe(0);
  });

  it('getMonthlyData debería devolver 0 en los meses con error', async () => {
    prismaMock.machine.findUnique.mockResolvedValue(null);

    const calc = await build(CapacityUtilizationCalculator);
    const result = await calc.getMonthlyData('m1', 2024);

    expect(result).toHaveLength(12);
    expect(result.every((m) => m.value === 0)).toBe(true);
  });
});

describe('EconomicInventoryValueCalculator', () => {
  it('debería calcular el valor económico del inventario', async () => {
    prismaMock.physicalInventory.findMany.mockResolvedValue([
      { theoreticalQuantity: 10, product: { unitCost: 100 } },
      { theoreticalQuantity: 5, product: { unitCost: 200 } },
    ]);

    const calc = await build(EconomicInventoryValueCalculator);
    const result = await calc.calculate('c1', END);

    expect(result.totalUnits).toBe(15);
    expect(result.economicInventoryValue).toBe(2000);
  });

  it('debería retornar un mensaje cuando no hay valor de inventario', async () => {
    prismaMock.physicalInventory.findMany.mockResolvedValue([]);

    const calc = await build(EconomicInventoryValueCalculator);
    const result = await calc.calculate('c1', END);

    expect(result.economicInventoryValue).toBe(0);
    expect(result.totalUnits).toBe(0);
    expect(result.message).toContain('No se encontraron datos');
  });
});

describe('InventoryAgingCalculator', () => {
  it('debería marcar como obsoletos los productos sin movimiento reciente', async () => {
    const old = new Date();
    old.setDate(old.getDate() - 200);
    const recent = new Date();

    prismaMock.product.findMany.mockResolvedValue([
      { inventoryMovements: [{ movementDate: old }] },
      { inventoryMovements: [{ movementDate: recent }] },
    ]);

    const calc = await build(InventoryAgingCalculator);
    const result = await calc.calculate('c1');

    // stock mock = 100 por producto => total 200, obsoleto 100 => 50%
    expect(result.totalUnits).toBe(200);
    expect(result.obsoleteUnits).toBe(100);
    expect(result.agingPercentage).toBe(50);
  });

  it('debería retornar 0% cuando no hay productos', async () => {
    prismaMock.product.findMany.mockResolvedValue([]);

    const calc = await build(InventoryAgingCalculator);
    const result = await calc.calculate('c1');

    expect(result.agingPercentage).toBe(0);
  });
});

describe('InventoryDurationCalculator', () => {
  it('debería calcular los días de inventario', async () => {
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalCost: 30000 } });
    prismaMock.inventoryMovement.findMany.mockResolvedValue([
      { quantity: 100, unitCost: 100, movementType: 'IN' },
      { quantity: 20, unitCost: 100, movementType: 'OUT' },
    ]);

    const calc = await build(InventoryDurationCalculator);
    const result = await calc.calculate('c1', END);

    // finalInventory = 8000; avgDaily = 1000; days = 8
    expect(result.finalInventoryValue).toBe(8000);
    expect(result.averageDailySales).toBe(1000);
    expect(result.daysOfInventory).toBe(8);
  });

  it('debería retornar 0 días cuando no hay ventas', async () => {
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalCost: 0 } });
    prismaMock.inventoryMovement.findMany.mockResolvedValue([
      { quantity: 10, unitCost: 100, movementType: 'PURCHASE' },
    ]);

    const calc = await build(InventoryDurationCalculator);
    const result = await calc.calculate('c1', END);

    expect(result.daysOfInventory).toBe(0);
  });
});

describe('MachinePerformanceCalculator', () => {
  it('debería calcular el rendimiento de la máquina', async () => {
    prismaMock.machine.findUnique.mockResolvedValue({ name: 'M1', efficiencyRate: 0.9, maxCapacity: 500 });
    prismaMock.productionRecord.aggregate.mockResolvedValue({ _sum: { quantityProduced: 400 } });

    const calc = await build(MachinePerformanceCalculator);
    const result = await calc.calculate('m1', START, END);

    expect(result.performancePercentage).toBe(80);
    expect(result.realProduction).toBe(400);
    expect(result.standardCapacity).toBe(500);
  });

  it('debería lanzar error si la máquina no existe', async () => {
    prismaMock.machine.findUnique.mockResolvedValue(null);

    const calc = await build(MachinePerformanceCalculator);
    await expect(calc.calculate('m1', START, END)).rejects.toThrow('Machine not found');
  });
});

describe('MerchandiseRotationCalculator', () => {
  it('debería calcular la tasa de rotación', async () => {
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalCost: 20000 } });
    prismaMock.inventoryMovement.findMany.mockResolvedValue([
      { quantity: 100, unitCost: 100, movementType: 'IN' },
    ]);

    const calc = await build(MerchandiseRotationCalculator);
    const result = await calc.calculate('c1', START, END);

    // sales 20000 / inventory 10000 = 2
    expect(result.totalSalesValue).toBe(20000);
    expect(result.averageInventoryValue).toBe(10000);
    expect(result.rotationRate).toBe(2);
  });

  it('debería retornar 0 cuando el inventario promedio no es positivo', async () => {
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalCost: 20000 } });
    prismaMock.inventoryMovement.findMany.mockResolvedValue([]);

    const calc = await build(MerchandiseRotationCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.rotationRate).toBe(0);
  });
});
