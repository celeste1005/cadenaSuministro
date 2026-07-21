import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../src/prisma/prisma.service';
import { OrderQualityCalculator } from '../../../src/modules/purchasing/calculators/order-quality.calculator';
import { PurchaseVolumeCalculator } from '../../../src/modules/purchasing/calculators/purchase-volume.calculator';
import { SupplierCertificationCalculator } from '../../../src/modules/purchasing/calculators/supplier-certification.calculator';
import { PerfectReceiptsCalculator } from '../../../src/modules/purchasing/calculators/perfect-receipts.calculator';

const START = new Date('2024-01-01');
const END = new Date('2024-03-31');

const prismaMock = {
  purchaseOrder: {
    count: jest.fn(),
    aggregate: jest.fn(),
    findMany: jest.fn(),
    groupBy: jest.fn(),
  },
  sale: { aggregate: jest.fn() },
  supplier: { count: jest.fn(), findMany: jest.fn() },
};

async function build<T>(provider: new (...args: never[]) => T): Promise<T> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [provider, { provide: PrismaService, useValue: prismaMock }],
  }).compile();
  return module.get<T>(provider);
}

afterEach(() => jest.clearAllMocks());

describe('OrderQualityCalculator', () => {
  it('debería calcular el % de pedidos sin problemas', async () => {
    prismaMock.purchaseOrder.count.mockResolvedValueOnce(100).mockResolvedValueOnce(90);

    const calc = await build(OrderQualityCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalOrders).toBe(100);
    expect(result.ordersWithoutIssues).toBe(90);
    expect(result.qualityPercentage).toBe(90);
  });

  it('debería retornar 0% cuando no hay pedidos', async () => {
    prismaMock.purchaseOrder.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    const calc = await build(OrderQualityCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.qualityPercentage).toBe(0);
  });

  it('debería excluir pedidos rechazados de los "sin problemas"', async () => {
    prismaMock.purchaseOrder.count.mockResolvedValue(0);

    const calc = await build(OrderQualityCalculator);
    await calc.calculate('c1', START, END);

    expect(prismaMock.purchaseOrder.count).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: { not: 'rejected' }, rejectionReason: null }),
      }),
    );
  });
});

describe('PurchaseVolumeCalculator', () => {
  it('debería calcular el % de compras sobre ventas', async () => {
    prismaMock.purchaseOrder.aggregate.mockResolvedValue({ _sum: { totalAmount: 40000 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 100000 } });

    const calc = await build(PurchaseVolumeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalPurchases).toBe(40000);
    expect(result.totalSales).toBe(100000);
    expect(result.volumePercentage).toBe(40);
  });

  it('debería considerar solo compras aprobadas', async () => {
    prismaMock.purchaseOrder.aggregate.mockResolvedValue({ _sum: { totalAmount: 0 } });
    prismaMock.sale.aggregate.mockResolvedValue({ _sum: { totalAmount: 0 } });

    const calc = await build(PurchaseVolumeCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.volumePercentage).toBe(0);
    expect(prismaMock.purchaseOrder.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'approved' }) }),
    );
  });
});

describe('SupplierCertificationCalculator', () => {
  it('debería calcular el % de proveedores certificados', async () => {
    prismaMock.supplier.count.mockResolvedValueOnce(20).mockResolvedValueOnce(5);

    const calc = await build(SupplierCertificationCalculator);
    const result = await calc.calculate('c1');

    expect(result.totalSuppliers).toBe(20);
    expect(result.certifiedSuppliers).toBe(5);
    expect(result.certificationPercentage).toBe(25);
  });

  it('debería retornar 0% cuando no hay proveedores', async () => {
    prismaMock.supplier.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    const calc = await build(SupplierCertificationCalculator);
    const result = await calc.calculate('c1');

    expect(result.certificationPercentage).toBe(0);
  });
});

describe('PerfectReceiptsCalculator', () => {
  it('debería calcular el % de pedidos rechazados con desglose por proveedor y motivos', async () => {
    prismaMock.purchaseOrder.findMany.mockResolvedValue([
      { status: 'rejected', rejectionReason: 'damaged', supplier: { id: 's1', name: 'Prov 1' } },
      { status: 'approved', rejectionReason: null, supplier: { id: 's1', name: 'Prov 1' } },
      { status: 'approved', rejectionReason: 'late', supplier: { id: 's2', name: 'Prov 2' } },
      { status: 'approved', rejectionReason: null, supplier: { id: 's2', name: 'Prov 2' } },
    ]);

    // groupBy #1: totales por proveedor
    prismaMock.purchaseOrder.groupBy
      .mockResolvedValueOnce([
        { supplierId: 's1', _count: { id: 2 } },
        { supplierId: 's2', _count: { id: 2 } },
      ])
      // groupBy #2: rechazados por proveedor
      .mockResolvedValueOnce([
        { supplierId: 's1', _count: { id: 1 } },
        { supplierId: 's2', _count: { id: 1 } },
      ])
      // groupBy #3: top motivos de rechazo
      .mockResolvedValueOnce([
        { rejectionReason: 'damaged', _count: { id: 1 } },
        { rejectionReason: 'late', _count: { id: 1 } },
      ]);

    prismaMock.supplier.findMany.mockResolvedValue([
      { id: 's1', name: 'Prov 1' },
      { id: 's2', name: 'Prov 2' },
    ]);

    const calc = await build(PerfectReceiptsCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalOrdersReceived).toBe(4);
    expect(result.rejectedOrders).toBe(2);
    expect(result.rejectedPercentage).toBe(50);
    expect(result.rejectedBySupplier).toHaveLength(2);
    expect(result.rejectedBySupplier[0]).toMatchObject({
      supplierId: 's1',
      supplierName: 'Prov 1',
      rejectedOrders: 1,
      totalOrders: 2,
      rejectionRate: 50,
    });
    expect(result.topRejectionReasons).toEqual([
      { reason: 'damaged', count: 1 },
      { reason: 'late', count: 1 },
    ]);
  });

  it('debería retornar 0% cuando no hay órdenes recibidas', async () => {
    prismaMock.purchaseOrder.findMany.mockResolvedValue([]);
    prismaMock.purchaseOrder.groupBy.mockResolvedValue([]);
    prismaMock.supplier.findMany.mockResolvedValue([]);

    const calc = await build(PerfectReceiptsCalculator);
    const result = await calc.calculate('c1', START, END);

    expect(result.totalOrdersReceived).toBe(0);
    expect(result.rejectedPercentage).toBe(0);
    expect(result.rejectedBySupplier).toEqual([]);
    expect(result.topRejectionReasons).toEqual([]);
  });

  it('getTimeSeries debería generar un punto por mes del rango', async () => {
    prismaMock.purchaseOrder.aggregate.mockResolvedValue({ _count: { id: 10 } });
    prismaMock.purchaseOrder.count.mockResolvedValue(2);

    const calc = await build(PerfectReceiptsCalculator);
    const result = await calc.getTimeSeries('c1', new Date('2024-01-15'), new Date('2024-03-15'));

    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({ value: 20, totalOrders: 10, rejectedOrders: 2 });
  });
});
