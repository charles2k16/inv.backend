import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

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
  const permissions = await Promise.all(
    PERMISSION_CODES.map((code) => prisma.permission.upsert({ where: { code }, update: {}, create: { code } })),
  );
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: {},
    create: { name: 'SUPER_ADMIN', description: 'Full platform access' },
  });
  await Promise.all(
    permissions.map((p) =>
      prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: p.id } },
        update: {},
        create: { roleId: superAdminRole.id, permissionId: p.id },
      }),
    ),
  );

  const devAdminPasswordHash = await argon2.hash('ChangeMe123!', { type: argon2.argon2id });
  const devAdmin = await prisma.adminAccount.upsert({
    where: { email: 'admin@platform.local' },
    update: {},
    create: { firstName: 'Dev', lastName: 'Admin', email: 'admin@platform.local', passwordHash: devAdminPasswordHash },
  });
  await prisma.adminRole.upsert({
    where: { adminId_roleId: { adminId: devAdmin.id, roleId: superAdminRole.id } },
    update: {},
    create: { adminId: devAdmin.id, roleId: superAdminRole.id },
  });

  console.log('Seed complete.');
  console.log('Dev admin login: admin@platform.local / ChangeMe123!  (local dev only — rotate before any shared environment)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
