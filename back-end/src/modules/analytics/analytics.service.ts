import { PrismaService } from '@database/prisma.service';
import { Injectable } from '@nestjs/common';

type Period = 'day' | 'week' | 'month' | 'year';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getRevenue(
    tenantId: string,
    period: Period = 'month',
    from?: Date,
    to?: Date,
  ) {
    const { start, end } = this.resolvePeriodRange(period, from, to);

    const result = await this.prisma.client.$queryRaw<
      Array<{ period: string; total: string; count: bigint }>
    >`
      SELECT
        date_trunc(${period}, "occurredAt") AS period,
        SUM("totalAmount") AS total,
        COUNT(*) AS count
      FROM "Transaction"
      WHERE
        "tenantId" = ${tenantId}
        AND "type" = 'SALE'
        AND "status" = 'CONFIRMED'
        AND "occurredAt" >= ${start}
        AND "occurredAt" <= ${end}
      GROUP BY date_trunc(${period}, "occurredAt")
      ORDER BY period ASC
    `;

    return result.map((row) => ({
      period: row.period,
      total: Number(row.total),
      count: Number(row.count),
    }));
  }

  async getTopProducts(tenantId: string, limit = 10) {
    const result = await this.prisma.client.$queryRaw<
      Array<{ productId: string; name: string; totalQty: string; totalRevenue: string }>
    >`
      SELECT
        p.id AS "productId",
        p.name,
        SUM(ti.quantity) AS "totalQty",
        SUM(ti.subtotal) AS "totalRevenue"
      FROM "TransactionItem" ti
      JOIN "Product" p ON p.id = ti."productId"
      JOIN "Transaction" t ON t.id = ti."transactionId"
      WHERE
        t."tenantId" = ${tenantId}
        AND t.type = 'SALE'
        AND t.status = 'CONFIRMED'
      GROUP BY p.id, p.name
      ORDER BY "totalRevenue" DESC
      LIMIT ${limit}
    `;

    return result.map((row) => ({
      productId: row.productId,
      name: row.name,
      totalQty: Number(row.totalQty),
      totalRevenue: Number(row.totalRevenue),
    }));
  }

  async getTopCustomers(tenantId: string, limit = 10) {
    const result = await this.prisma.client.$queryRaw<
      Array<{ customerId: string; name: string; totalSpent: string; txCount: bigint }>
    >`
      SELECT
        c.id AS "customerId",
        c.name,
        SUM(t."totalAmount") AS "totalSpent",
        COUNT(t.id) AS "txCount"
      FROM "Transaction" t
      JOIN "Customer" c ON c.id = t."customerId"
      WHERE
        t."tenantId" = ${tenantId}
        AND t.type = 'SALE'
        AND t.status = 'CONFIRMED'
        AND t."customerId" IS NOT NULL
      GROUP BY c.id, c.name
      ORDER BY "totalSpent" DESC
      LIMIT ${limit}
    `;

    return result.map((row) => ({
      customerId: row.customerId,
      name: row.name,
      totalSpent: Number(row.totalSpent),
      txCount: Number(row.txCount),
    }));
  }

  async getStockAlerts(tenantId: string) {
    return this.prisma.client.$queryRaw<
      Array<{
        id: string;
        name: string;
        unit: string;
        stock: string;
        lowStockThreshold: string;
      }>
    >`
      SELECT id, name, unit, stock, "lowStockThreshold"
      FROM "Product"
      WHERE
        "tenantId" = ${tenantId}
        AND "isActive" = true
        AND stock IS NOT NULL
        AND "lowStockThreshold" IS NOT NULL
        AND stock <= "lowStockThreshold"
      ORDER BY (stock / "lowStockThreshold") ASC
    `;
  }

  private resolvePeriodRange(period: Period, from?: Date, to?: Date) {
    const now = new Date();
    let start: Date;
    let end: Date;

    if (from && to) {
      return { start: from, end: to };
    }

    switch (period) {
      case 'day':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        end = now;
        break;
      case 'week':
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        end = now;
        break;
      case 'year':
        start = new Date(now.getFullYear(), 0, 1);
        end = now;
        break;
      default: // month
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = now;
        break;
    }

    return { start, end };
  }
}
