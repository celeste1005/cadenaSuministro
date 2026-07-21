import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { CostPerSquareMeterCalculator } from '../../../src/modules/warehousing/calculators/cost-per-square-meter.calculator';
import { DispatchComplianceCalculator } from '../../../src/modules/warehousing/calculators/dispatch-compliance.calculator';
import { DispatchCostPerEmployeeCalculator } from '../../../src/modules/warehousing/calculators/dispatch-cost-per-employee.calculator';
import { DispatchedUnitCostCalculator } from '../../../src/modules/warehousing/calculators/dispatched-unit-cost.calculator';
import { StoredUnitCostCalculator } from '../../../src/modules/warehousing/calculators/stored-unit-cost.calculator';
import { UnitsPerEmployeeCalculator } from '../../../src/modules/warehousing/calculators/units-per-employee.calculator';

const START = new Date('2024-01-01');
const END = new Date('2024-01-31');

const prismaMock = {
  warehouse: { findUnique: jest.fn() },
  operationalCost: { aggregate: jest.fn() },
  sale: { count: jest.fn() },
  dispatch: { count: jest.fn() },
  employee: { count: jest.fn() },
  dispatchLine: { aggregate: jest.fn() },
  inventoryMovement: { aggregate: jest.fn() },
};

async function build<T>(provider: new (...args: never[]) => T): Promise<T> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [provider, { provide: PrismaService, useValue: prismaMock }],
  }).compile();
  return module.get<T>(provider);
}

afterEach(() => jest.clearAllMocks());

describe('CostPerSquareMeterCalculator', () => {
  it('debería calcular el costo por metro cuadrado', async () => {
    prismaMock.warehouse.findUnique.mockResolvedValue({ name: 'W1', usableAreaM2: 500 });
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 25000 } });

    const calc = await build(CostPerSquareMeterCalculator);
    const result = await calc.calculate('w1', START, END);

    expect(result.costPerM2).toBe(50);
    expect(result.totalCost).toBe(25000);
    expect(result.usableArea).toBe(500);
    expect(result.warehouseName).toBe('W1');
  });

  it('debería lanzar error si la bodega no existe', async () => {
    prismaMock.warehouse.findUnique.mockResolvedValue(null);

    const calc = await build(CostPerSquareMeterCalculator);
    await expect(calc.calculate('w1', START, END)).rejects.toThrow('Warehouse not found');
  });

  it('debería retornar 0 cuando el área utilizable es 0', async () => {
    prismaMock.warehouse.findUnique.mockResolvedValue({ name: 'W1', usableAreaM2: 0 });
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 25000 } });

    const calc = await build(CostPerSquareMeterCalculator);
    const result = await calc.calculate('w1', START, END);

    expect(result.costPerM2).toBe(0);
  });
});

describe('DispatchComplianceCalculator', () => {
  it('debería calcular el % de cumplimiento de despacho', async () => {
    prismaMock.sale.count.mockResolvedValue(100);
    prismaMock.dispatch.count.mockResolvedValue(95);

    const calc = await build(DispatchComplianceCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.ordersRequested).toBe(100);
    expect(result.ordersDispatched).toBe(95);
    expect(result.compliancePercentage).toBe(95);
  });

  it('debería retornar 0% cuando no hay pedidos solicitados', async () => {
    prismaMock.sale.count.mockResolvedValue(0);
    prismaMock.dispatch.count.mockResolvedValue(0);

    const calc = await build(DispatchComplianceCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.compliancePercentage).toBe(0);
  });
});

describe('DispatchCostPerEmployeeCalculator', () => {
  it('debería calcular el costo de despacho por empleado', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 20000 } });
    prismaMock.employee.count.mockResolvedValue(4);

    const calc = await build(DispatchCostPerEmployeeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalOperationalCost).toBe(20000);
    expect(result.totalEmployees).toBe(4);
    expect(result.costPerEmployee).toBe(5000);
  });

  it('debería retornar 0 cuando no hay empleados', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 20000 } });
    prismaMock.employee.count.mockResolvedValue(0);

    const calc = await build(DispatchCostPerEmployeeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.costPerEmployee).toBe(0);
  });
});

describe('DispatchedUnitCostCalculator', () => {
  it('debería calcular el costo por unidad despachada', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 10000 } });
    prismaMock.dispatchLine.aggregate.mockResolvedValue({ _sum: { quantityDispatched: 500 } });

    const calc = await build(DispatchedUnitCostCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalOperationalCost).toBe(10000);
    expect(result.totalUnitsDispatched).toBe(500);
    expect(result.costPerDispatchedUnit).toBe(20);
  });

  it('debería retornar 0 cuando no hay unidades despachadas', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 10000 } });
    prismaMock.dispatchLine.aggregate.mockResolvedValue({ _sum: { quantityDispatched: 0 } });

    const calc = await build(DispatchedUnitCostCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.costPerDispatchedUnit).toBe(0);
  });
});

describe('StoredUnitCostCalculator', () => {
  it('debería calcular el costo de almacenamiento por unidad', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 8000 } });
    prismaMock.inventoryMovement.aggregate.mockResolvedValue({ _sum: { quantity: 400 } });

    const calc = await build(StoredUnitCostCalculator);
    const result = await calc.calculate('w1', START, END);

    expect(result.totalWarehousingCost).toBe(8000);
    expect(result.totalUnitsStored).toBe(400);
    expect(result.costPerUnit).toBe(20);
  });

  it('debería retornar 0 cuando no hay unidades almacenadas', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 8000 } });
    prismaMock.inventoryMovement.aggregate.mockResolvedValue({ _sum: { quantity: 0 } });

    const calc = await build(StoredUnitCostCalculator);
    const result = await calc.calculate('w1', START, END);

    expect(result.costPerUnit).toBe(0);
  });
});

describe('UnitsPerEmployeeCalculator', () => {
  it('debería calcular las unidades despachadas por empleado', async () => {
    prismaMock.dispatchLine.aggregate.mockResolvedValue({ _sum: { quantityDispatched: 900 } });
    prismaMock.employee.count.mockResolvedValue(3);

    const calc = await build(UnitsPerEmployeeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalUnitsDispatched).toBe(900);
    expect(result.totalEmployees).toBe(3);
    expect(result.unitsPerEmployee).toBe(300);
  });

  it('debería retornar 0 cuando no hay empleados', async () => {
    prismaMock.dispatchLine.aggregate.mockResolvedValue({ _sum: { quantityDispatched: 900 } });
    prismaMock.employee.count.mockResolvedValue(0);

    const calc = await build(UnitsPerEmployeeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.unitsPerEmployee).toBe(0);
  });
});
