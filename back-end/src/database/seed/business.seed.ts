import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from './prisma-client';

/** Seed 20 produits de poissonnerie pour "maison-poisson". */
export async function seedProducts(tenantId: string): Promise<string[]> {
  console.log('  Seeding products (fishery)...');

  const existing = await prisma.product.count({ where: { tenantId } });
  if (existing > 0) {
    console.log(`  ✓ Products already seeded (${existing})`);
    const ids = await prisma.product.findMany({ where: { tenantId }, select: { id: true } });
    return ids.map((p) => p.id);
  }

  const products = [
    { name: 'Thiof', sku: 'FISH-001', unit: 'kg', unitPrice: 3500, stock: 150, lowStockThreshold: 20 },
    { name: 'Capitaine', sku: 'FISH-002', unit: 'kg', unitPrice: 2800, stock: 80, lowStockThreshold: 15 },
    { name: 'Sole', sku: 'FISH-003', unit: 'kg', unitPrice: 4200, stock: 60, lowStockThreshold: 10 },
    { name: 'Barracuda', sku: 'FISH-004', unit: 'kg', unitPrice: 2200, stock: 100, lowStockThreshold: 20 },
    { name: 'Dorade', sku: 'FISH-005', unit: 'kg', unitPrice: 2500, stock: 90, lowStockThreshold: 15 },
    { name: 'Mérou', sku: 'FISH-006', unit: 'kg', unitPrice: 5000, stock: 40, lowStockThreshold: 8 },
    { name: 'Carpe', sku: 'FISH-007', unit: 'kg', unitPrice: 1800, stock: 200, lowStockThreshold: 30 },
    { name: 'Maquereau', sku: 'FISH-008', unit: 'kg', unitPrice: 1200, stock: 250, lowStockThreshold: 40 },
    { name: 'Sardine', sku: 'FISH-009', unit: 'kg', unitPrice: 600, stock: 500, lowStockThreshold: 80 },
    { name: 'Crevettes tigrées', sku: 'CREV-001', unit: 'kg', unitPrice: 6500, stock: 30, lowStockThreshold: 5 },
    { name: 'Crevettes roses', sku: 'CREV-002', unit: 'kg', unitPrice: 4500, stock: 45, lowStockThreshold: 8 },
    { name: 'Homard', sku: 'CRUS-001', unit: 'pièce', unitPrice: 8000, stock: 15, lowStockThreshold: 3 },
    { name: 'Crabe', sku: 'CRUS-002', unit: 'kg', unitPrice: 3500, stock: 25, lowStockThreshold: 5 },
    { name: 'Calmar', sku: 'CEPH-001', unit: 'kg', unitPrice: 2800, stock: 60, lowStockThreshold: 10 },
    { name: 'Pieuvre', sku: 'CEPH-002', unit: 'kg', unitPrice: 2000, stock: 40, lowStockThreshold: 8 },
    { name: 'Poisson fumé (Thiof)', sku: 'SMK-001', unit: 'kg', unitPrice: 5500, stock: 20, lowStockThreshold: 5 },
    { name: 'Poisson séché', sku: 'DRY-001', unit: 'kg', unitPrice: 4000, stock: 35, lowStockThreshold: 8 },
    { name: 'Huile de poisson', sku: 'OIL-001', unit: 'litre', unitPrice: 1500, stock: 100, lowStockThreshold: 20 },
    { name: 'Glace industrielle', sku: 'ICE-001', unit: 'kg', unitPrice: 150, stock: 1000, lowStockThreshold: 200 },
    { name: 'Sachets emballage', sku: 'PKG-001', unit: 'unité', unitPrice: 25, stock: 5000, lowStockThreshold: 500 },
  ];

  const created = await Promise.all(
    products.map((p) =>
      prisma.product.create({
        data: {
          tenantId,
          name: p.name,
          sku: p.sku,
          unit: p.unit,
          unitPrice: new Decimal(p.unitPrice),
          stock: new Decimal(p.stock),
          lowStockThreshold: new Decimal(p.lowStockThreshold),
          isActive: true,
        },
      }),
    ),
  );

  console.log(`  ✓ ${created.length} products seeded`);
  return created.map((p) => p.id);
}

/** Seed 10 clients pour "maison-poisson". */
export async function seedCustomers(tenantId: string): Promise<string[]> {
  console.log('  Seeding customers...');

  const existing = await prisma.customer.count({ where: { tenantId } });
  if (existing > 0) {
    console.log(`  ✓ Customers already seeded (${existing})`);
    const ids = await prisma.customer.findMany({ where: { tenantId }, select: { id: true } });
    return ids.map((c) => c.id);
  }

  const customers = [
    { name: 'Restaurant Le Dauphin', type: 'BUSINESS' as const, phone: '+2250700001001', email: 'contact@ledauphin.ci' },
    { name: 'Hôtel Ivoire Palace', type: 'BUSINESS' as const, phone: '+2250700002002' },
    { name: 'Traiteur Abidjan Events', type: 'BUSINESS' as const, phone: '+2250700003003' },
    { name: 'Supermarché Prix Bas', type: 'BUSINESS' as const, phone: '+2250700004004' },
    { name: 'Kouame Adou', type: 'INDIVIDUAL' as const, phone: '+2250700005005' },
    { name: 'Fatou Diallo', type: 'INDIVIDUAL' as const, phone: '+2250700006006' },
    { name: 'Restaurant Chez Maman', type: 'BUSINESS' as const, phone: '+2250700007007' },
    { name: 'Marché Adjamé (Grossiste)', type: 'BUSINESS' as const, phone: '+2250700008008' },
    { name: 'Yao Kouassi', type: 'INDIVIDUAL' as const, phone: '+2250700009009' },
    { name: 'Bintou Traoré', type: 'INDIVIDUAL' as const, phone: '+2250700010010' },
  ];

  const created = await Promise.all(
    customers.map((c) =>
      prisma.customer.create({
        data: { tenantId, ...c },
      }),
    ),
  );

  console.log(`  ✓ ${created.length} customers seeded`);
  return created.map((c) => c.id);
}

/** Seed 50 transactions sur 3 mois pour "maison-poisson". */
export async function seedTransactions(
  tenantId: string,
  adminUserId: string,
  productIds: string[],
  customerIds: string[],
): Promise<void> {
  console.log('  Seeding transactions...');

  const existing = await prisma.transaction.count({ where: { tenantId } });
  if (existing > 0) {
    console.log(`  ✓ Transactions already seeded (${existing})`);
    return;
  }

  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, unitPrice: true },
  });

  const now = new Date();
  const transactions = [];

  for (let i = 0; i < 50; i++) {
    const daysAgo = Math.floor(Math.random() * 90); // 3 mois
    const occurredAt = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const product = products[i % products.length];
    const qty = new Decimal(1 + Math.floor(Math.random() * 20));
    const price = product.unitPrice;
    const subtotal = qty.mul(price);
    const year = occurredAt.getFullYear();
    const seq = String(i + 1).padStart(6, '0');

    transactions.push(
      prisma.transaction.create({
        data: {
          tenantId,
          reference: `TX-${year}-${seq}`,
          type: 'SALE',
          status: 'CONFIRMED',
          customerId: customerIds[i % customerIds.length],
          totalAmount: subtotal,
          paymentMethod: i % 3 === 0 ? 'WAVE' : i % 3 === 1 ? 'CASH' : 'ORANGE_MONEY',
          occurredAt,
          createdBy: adminUserId,
          items: {
            create: [{ productId: product.id, quantity: qty, unitPrice: price, subtotal }],
          },
        },
      }),
    );
  }

  await Promise.all(transactions);
  console.log(`  ✓ 50 transactions seeded`);
}
