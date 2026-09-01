import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

// Keep the pool tiny — Supabase session pooler defaults to ~15 clients.
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL?.includes('?')
        ? `${process.env.DATABASE_URL}&connection_limit=1`
        : `${process.env.DATABASE_URL ?? ''}?connection_limit=1`,
    },
  },
});

const PERMISSION_CODES = [
  'users:view', 'users:manage',
  'investments:view', 'investments:approve',
  'deposits:view', 'deposits:approve',
  'withdrawals:view', 'withdrawals:approve',
  'plans:view', 'plans:edit',
  'wallets:adjust',
  'audit:view',
  'settings:view', 'settings:manage',
  'reports:view', 'reports:generate',
  'support:view', 'support:manage',
  'fraud:view', 'fraud:review',
  'kyc:review',
  'admin_accounts:view', 'admin_accounts:manage',
  'admin_roles:view', 'admin_roles:manage',
  'notifications:broadcast',
  'transparency:publish',
];

async function main() {
  // ---- Investment catalog (Phase 1 PRD categories + confirmed rules) ----
  const forex = await prisma.investmentCategory.upsert({
    where: { type: 'FOREX' },
    update: {},
    create: { type: 'FOREX', name: 'Forex Trading', description: 'Managed forex investment plans.' },
  });
  await prisma.investmentCategory.upsert({
    where: { type: 'CRYPTO' },
    update: {},
    create: { type: 'CRYPTO', name: 'Cryptocurrency', description: 'Managed cryptocurrency investment plans — no exchange integration (Phase 2 confirmed decision).' },
  });
  const agriculture = await prisma.investmentCategory.upsert({
    where: { type: 'AGRICULTURE' },
    update: {},
    create: { type: 'AGRICULTURE', name: 'Agriculture', description: 'Invest in real agricultural projects.' },
  });

  const poultry = await prisma.agricultureSector.upsert({
    where: { slug: 'poultry' },
    update: {},
    create: {
      categoryId: agriculture.id,
      name: 'Poultry',
      slug: 'poultry',
      description: 'Poultry farming projects.',
      expectedDurationDays: 90,
      images: [],
      videos: [],
    },
  });

  await prisma.investmentPlan.upsert({
    where: { id: 'seed-forex-standard' },
    update: {},
    create: {
      id: 'seed-forex-standard',
      categoryId: forex.id,
      name: 'Forex Standard Plan',
      description: '20% target monthly return, flexible payout frequency.',
      minAmount: 500,
      maxAmount: 20000,
      stepAmount: 100,
      durationDays: 30,
      monthlyReturnPercent: 20,
      supportedFrequencies: ['DAILY', 'WEEKLY', 'MONTHLY'],
      riskLevel: 'MEDIUM',
    },
  });

  await prisma.investmentPlan.upsert({
    where: { id: 'seed-poultry-90' },
    update: {},
    create: {
      id: 'seed-poultry-90',
      categoryId: agriculture.id,
      agricultureSectorId: poultry.id,
      name: 'Poultry 90-Day Cycle',
      description: '15% target monthly return over a 90-day poultry cycle.',
      minAmount: 200,
      maxAmount: 10000,
      stepAmount: 100,
      durationDays: 90,
      monthlyReturnPercent: 15,
      supportedFrequencies: ['MONTHLY', 'END_OF_TERM'],
      riskLevel: 'LOW',
    },
  });

  // ---- Platform settings (Phase 1 confirmed: 20% referral, GHS, etc.) ----
  await prisma.setting.upsert({ where: { key: 'referral_bonus_percent_default' }, update: {}, create: { key: 'referral_bonus_percent_default', value: 20 } });
  await prisma.setting.upsert({ where: { key: 'withdrawal_minimum' }, update: {}, create: { key: 'withdrawal_minimum', value: 100 } });
  await prisma.setting.upsert({ where: { key: 'otp_expiry_seconds' }, update: {}, create: { key: 'otp_expiry_seconds', value: 300 } });
  await prisma.setting.upsert({ where: { key: 'base_currency' }, update: {}, create: { key: 'base_currency', value: 'GHS' } });

  // ---- RBAC: a SUPER_ADMIN role with every permission, plus one dev admin ----
  // Sequential upserts — parallel Promise.all exhausts Supabase session pool.
  const permissions = [];
  for (const code of PERMISSION_CODES) {
    permissions.push(await prisma.permission.upsert({ where: { code }, update: {}, create: { code } }));
  }
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: {},
    create: { name: 'SUPER_ADMIN', description: 'Full platform access' },
  });
  for (const p of permissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: p.id } },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: p.id },
    });
  }

  const devAdminPasswordHash = await argon2.hash('ChangeMe123!', { type: argon2.argon2id });
  const devAdmin = await prisma.adminAccount.upsert({
    where: { email: 'admin@platform.local' },
    // Always reset the known local password on re-seed so a prior bad
    // hash (or a partial seed) does not leave you locked out of the
    // documented ChangeMe123! credentials.
    update: { passwordHash: devAdminPasswordHash, status: 'ACTIVE' },
    create: { firstName: 'Dev', lastName: 'Admin', email: 'admin@platform.local', passwordHash: devAdminPasswordHash },
  });
  await prisma.adminRole.upsert({
    where: { adminId_roleId: { adminId: devAdmin.id, roleId: superAdminRole.id } },
    update: {},
    create: { adminId: devAdmin.id, roleId: superAdminRole.id },
  });

  // ---- Demo investor + pending deposit so admin queues aren't empty ----
  const demoPasswordHash = await argon2.hash('Investor123!', { type: argon2.argon2id });
  const demoPinHash = await argon2.hash('258014', { type: argon2.argon2id });
  const demoUser = await prisma.user.upsert({
    where: { mobileNumber: '233200000001' },
    update: { pinHash: demoPinHash },
    create: {
      firstName: 'Ama',
      lastName: 'Mensah',
      mobileNumber: '233200000001',
      dateOfBirth: new Date('1995-06-15'),
      passwordHash: demoPasswordHash,
      pinHash: demoPinHash,
      referralCode: 'DEMOAMAA',
      status: 'ACTIVE',
      kycStatus: 'PENDING',
      mobileVerifiedAt: new Date(),
    },
  });
  for (const type of ['INVESTMENT', 'REFERRAL', 'WITHDRAWABLE'] as const) {
    await prisma.wallet.upsert({
      where: { userId_type: { userId: demoUser.id, type } },
      update: {},
      create: { userId: demoUser.id, type, balance: type === 'WITHDRAWABLE' ? 250 : 0, lockedBalance: 0 },
    });
  }

  const pendingInvestment = await prisma.investment.upsert({
    where: { id: 'seed-demo-investment-pending' },
    update: {},
    create: {
      id: 'seed-demo-investment-pending',
      userId: demoUser.id,
      planId: 'seed-forex-standard',
      amount: 1000,
      distributionFrequency: 'MONTHLY',
      status: 'PENDING_PAYMENT',
      projectedMonthlyReturnPercent: 20,
      projectedEarnings: 200,
      riskLevel: 'MEDIUM',
    },
  });
  await prisma.deposit.upsert({
    where: { id: 'seed-demo-deposit-pending' },
    update: {},
    create: {
      id: 'seed-demo-deposit-pending',
      userId: demoUser.id,
      investmentId: pendingInvestment.id,
      amount: 1000,
      providerCode: 'MTN_MOMO',
      providerReference: 'SEED-MOMO-001',
      status: 'PENDING',
    },
  });

  const withdrawable = await prisma.wallet.findUniqueOrThrow({
    where: { userId_type: { userId: demoUser.id, type: 'WITHDRAWABLE' } },
  });
  await prisma.withdrawal.upsert({
    where: { id: 'seed-demo-withdrawal-pending' },
    update: {},
    create: {
      id: 'seed-demo-withdrawal-pending',
      userId: demoUser.id,
      walletId: withdrawable.id,
      amount: 100,
      momoNumber: '233200000001',
      network: 'MTN',
      accountName: 'Ama Mensah',
      status: 'PENDING',
    },
  });

  await prisma.kycDocument.upsert({
    where: { id: 'seed-demo-kyc-pending' },
    update: {},
    create: {
      id: 'seed-demo-kyc-pending',
      userId: demoUser.id,
      documentType: 'GHANA_CARD',
      documentUrl: 'https://example.com/demo-ghana-card.jpg',
      status: 'PENDING',
    },
  });

  console.log('Seed complete.');
  console.log('Dev admin login: admin@platform.local / ChangeMe123!  (local dev only — rotate before any shared environment)');
  console.log('Demo investor: 233200000001 / password Investor123! / PIN 258014');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
