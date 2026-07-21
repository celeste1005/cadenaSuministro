import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { CostPerDriverCalculator } from '../../../src/modules/transport/calculators/cost-per-driver.calculator';
import { TransportComparativeCalculator } from '../../../src/modules/transport/calculators/transport-comparative.calculator';
import { TransportVsSalesCalculator } from '../../../src/modules/transport/calculators/transport-vs-sales.calculator';

const START = new Date('2024-01-01');
const END = new Date('2024-01-31');

const prismaMock = {
  transportCost: { aggregate: jest.fn() },
  employee: { count: jest.fn() },
  dispatchLine: { aggregate: jest.fn() },
  sale: { aggregate: jest.fn() },
};

async function build<T>(provider: new (...args: never[]) => T): Promise<T> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [provider, { provide: PrismaService, useValue: prismaMock }],
  }).compile();
  return module.get<T>(provider);
}

afterEach(() => jest.clearAllMocks());

describe('CostPerDriverCalculator', () => {
  it('debería calcular el costo por conductor', async () => {
    prismaMock.transportCost.aggregate.mockResolvedValue({ _sum: { amount: 30000 } });
    prismaMock.employee.count.mockResolvedValue(6);

    const calc = await build(CostPerDriverCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalTransportCost).toBe(30000);
    expect(result.totalDrivers).toBe(6);
    expect(result.costPerDriver).toBe(5000);
  });

  it('debería retornar 0 cuando no hay conductores', async () => {
    prismaMock.transportCost.aggregate.mockResolvedValue({ _sum: { amount: 30000 } });
    prismaMock.employee.count.mockResolvedValue(0);

    const calc = await build(CostPerDriverCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.costPerDriver).toBe(0);
  });
});

describe('TransportComparativeCalculator', () => {
  it('debería calcular costos por unidad y ratio de eficiencia', async () => {
    prismaMock.transportCost.aggregate.mockResolvedValue({ _sum: { amount: 10000 } });
    prismaMock.dispatchLine.aggregate.mockResolvedValue({ _sum: { quantityDispatched: 100 } });

    const calc = await build(TransportComparativeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.ownCostPerUnit).toBe(100);
    expect(result.thirdPartyCostPerUnit).toBe(100);
    expect(result.efficiencyRatio).toBe(1);
  });

  it('debería retornar 0 cuando no hay unidades transportadas', async () => {
    prismaMock.transportCost.aggregate.mockResolvedValue({ _sum: { amount: 10000 } });
    prismaMock.dispatchLine.aggregate.mockResolvedValue({ _sum: { quantityDispatched: 0 } });

    const calc = await build(TransportComparativeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.ownCostPerUnit).toBe(0);
    expect(result.efficiencyRatio).toBe(0);
  });
});

describe('TransportVsSalesCalculator', () => {
  it('debería calcular el % de costo de transporte sobre ventas', async () => {
    prismaMock.transportCost.aggregate.mockResolvedValue({ _sum: { amount: 12000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 100000 } });

    const calc = await build(TransportVsSalesCalculator);
    const result = await calc.calculate('c1', 2024);

    expect(result.totalTransportCost).toBe(12000);
    expect(result.totalSales).toBe(100000);
    expect(result.percentage).toBe(12);
  });

  it('debería retornar 0% cuando no hay ventas', async () => {
    prismaMock.transportCost.aggregate.mockResolvedValue({ _sum: { amount: 12000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 0 } });

    const calc = await build(TransportVsSalesCalculator);
    const result = await calc.calculate('c1', 2024);

    expect(result.percentage).toBe(0);
  });

  it('getMonthlyData debería retornar 12 meses con porcentaje', async () => {
    prismaMock.transportCost.aggregate.mockResolvedValue({ _sum: { amount: 1000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 10000 } });

    const calc = await build(TransportVsSalesCalculator);
    const result = await calc.getMonthlyData('c1', 2024);

    expect(result).toHaveLength(12);
    expect(result[0]).toMatchObject({ month: 'Ene', percentage: 10 });
  });
});
