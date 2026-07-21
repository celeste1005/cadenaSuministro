import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { CediCostVsSalesCalculator } from '../../../src/modules/customer-service/calculators/cedi-cost-vs-sales.calculator';
import { CompleteDeliveriesCalculator } from '../../../src/modules/customer-service/calculators/complete-deliveries.calculator';
import { DocumentationAccuracyCalculator } from '../../../src/modules/customer-service/calculators/documentation-accuracy.calculator';
import { LogisticsCostVsProfitCalculator } from '../../../src/modules/customer-service/calculators/logistics-cost-vs-profit.calculator';
import { LogisticsCostVsSalesCalculator } from '../../../src/modules/customer-service/calculators/logistics-cost-vs-sales.calculator';
import { OnTimeDeliveriesCalculator } from '../../../src/modules/customer-service/calculators/on-time-deliveries.calculator';
import { PerfectDeliveriesCalculator } from '../../../src/modules/customer-service/calculators/perfect-deliveries.calculator';

const START = new Date('2024-01-01');
const END = new Date('2024-01-31');

const prismaMock = {
  operationalCost: { aggregate: jest.fn() },
  sale: { aggregate: jest.fn() },
  dispatch: { count: jest.fn() },
};

async function build<T>(provider: new (...args: never[]) => T): Promise<T> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [provider, { provide: PrismaService, useValue: prismaMock }],
  }).compile();
  return module.get<T>(provider);
}

afterEach(() => jest.clearAllMocks());

describe('CediCostVsSalesCalculator', () => {
  it('debería calcular el % de costo CEDI sobre ventas', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 20000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 100000 } });

    const calc = await build(CediCostVsSalesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.cediCostVsSalesPercentage).toBe(20);
    expect(result.cediOperationalCost).toBe(20000);
    expect(result.totalSales).toBe(100000);
  });

  it('debería retornar 0% cuando no hay ventas', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 500 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: null } });

    const calc = await build(CediCostVsSalesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.cediCostVsSalesPercentage).toBe(0);
    expect(result.totalSales).toBe(0);
  });

  it('debería filtrar los costos por tipo WAREHOUSE_OPS', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 0 } });

    const calc = await build(CediCostVsSalesCalculator);
    await calc.calculate('c1', START, END);

    expect(prismaMock.operationalCost.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ costType: 'WAREHOUSE_OPS' }) }),
    );
  });
});

describe('CompleteDeliveriesCalculator', () => {
  it('debería calcular el % de entregas completas', async () => {
    prismaMock.dispatch.count.mockResolvedValueOnce(200).mockResolvedValueOnce(150);

    const calc = await build(CompleteDeliveriesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalOrders).toBe(200);
    expect(result.completeOrders).toBe(150);
    expect(result.completePercentage).toBe(75);
  });

  it('debería retornar 0% cuando no hay pedidos', async () => {
    prismaMock.dispatch.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    const calc = await build(CompleteDeliveriesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.completePercentage).toBe(0);
  });
});

describe('DocumentationAccuracyCalculator', () => {
  it('debería calcular el % de documentación correcta', async () => {
    prismaMock.dispatch.count.mockResolvedValueOnce(80).mockResolvedValueOnce(60);

    const calc = await build(DocumentationAccuracyCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.accuracyPercentage).toBe(75);
    expect(result.docsOkOrders).toBe(60);
    expect(result.totalOrders).toBe(80);
  });

  it('debería retornar 0% cuando no hay pedidos', async () => {
    prismaMock.dispatch.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    const calc = await build(DocumentationAccuracyCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.accuracyPercentage).toBe(0);
  });
});

describe('LogisticsCostVsProfitCalculator', () => {
  it('debería calcular el % de costo logístico sobre utilidad bruta', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 15000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 100000, totalCost: 70000 } });

    const calc = await build(LogisticsCostVsProfitCalculator);
    const result = await calc.calculate('c1', START, END);

    // grossProfit = 30000 => 15000/30000 = 50%
    expect(result.grossProfit).toBe(30000);
    expect(result.totalLogisticsCost).toBe(15000);
    expect(result.logisticsCostVsProfitPercentage).toBe(50);
  });

  it('debería retornar 0% cuando la utilidad bruta no es positiva', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 15000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 50000, totalCost: 60000 } });

    const calc = await build(LogisticsCostVsProfitCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.grossProfit).toBe(-10000);
    expect(result.logisticsCostVsProfitPercentage).toBe(0);
  });
});

describe('LogisticsCostVsSalesCalculator', () => {
  it('debería calcular el % de costo logístico sobre ventas', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 25000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 100000 } });

    const calc = await build(LogisticsCostVsSalesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.logisticsCostPercentage).toBe(25);
    expect(result.totalLogisticsCost).toBe(25000);
    expect(result.totalSales).toBe(100000);
  });

  it('debería retornar 0% cuando no hay ventas', async () => {
    prismaMock.operationalCost.aggregate.mockResolvedValue({ _sum: { amount: 25000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 0 } });

    const calc = await build(LogisticsCostVsSalesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.logisticsCostPercentage).toBe(0);
  });
});

describe('OnTimeDeliveriesCalculator', () => {
  it('debería calcular el % de entregas a tiempo', async () => {
    prismaMock.dispatch.count.mockResolvedValueOnce(50).mockResolvedValueOnce(45);

    const calc = await build(OnTimeDeliveriesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.onTimePercentage).toBe(90);
    expect(result.onTimeOrders).toBe(45);
    expect(result.totalOrders).toBe(50);
  });

  it('debería retornar 0% cuando no hay pedidos', async () => {
    prismaMock.dispatch.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    const calc = await build(OnTimeDeliveriesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.onTimePercentage).toBe(0);
  });
});

describe('PerfectDeliveriesCalculator', () => {
  it('debería calcular el % de entregas perfectas y sus sub-indicadores', async () => {
    // total, perfect, onTime, complete, docsOk
    prismaMock.dispatch.count
      .mockResolvedValueOnce(100)
      .mockResolvedValueOnce(80)
      .mockResolvedValueOnce(90)
      .mockResolvedValueOnce(85)
      .mockResolvedValueOnce(95);

    const calc = await build(PerfectDeliveriesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.perfectDeliveriesPercentage).toBe(80);
    expect(result.totalOrders).toBe(100);
    expect(result.perfectOrders).toBe(80);
    expect(result.onTimeOrders).toBe(90);
    expect(result.completeOrders).toBe(85);
    expect(result.docsOkOrders).toBe(95);
  });

  it('debería retornar 0% cuando no hay pedidos entregados', async () => {
    prismaMock.dispatch.count.mockResolvedValue(0);

    const calc = await build(PerfectDeliveriesCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.perfectDeliveriesPercentage).toBe(0);
  });

  it('getMonthlyData debería retornar 12 meses', async () => {
    prismaMock.dispatch.count.mockResolvedValue(10);

    const calc = await build(PerfectDeliveriesCalculator);
    const result = await calc.getMonthlyData('c1', 2024);

    expect(result).toHaveLength(12);
    expect(result[0]).toMatchObject({ month: 'Ene' });
    expect(result[11]).toMatchObject({ month: 'Dic' });
  });
});
