import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';

export async function listSettings() {
  return prisma.setting.findMany({ orderBy: { key: 'asc' } });
}

export async function updateSetting(adminId: string, key: string, value: unknown) {
  const existing = await prisma.setting.findUnique({ where: { key } });
  if (!existing) {
    return { success: false as const, setting: null, errors: [{ code: 'NOT_FOUND', message: 'Setting not found.' }] };
  }

  const setting = await prisma.$transaction(async (tx) => {
    const updated = await tx.setting.update({
      where: { key },
      data: { value: value as any, updatedById: adminId },
    });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'setting.update',
        entityType: 'Setting',
        entityId: key,
        beforeState: { value: existing.value } as object,
        afterState: { value } as object,
      },
    });
    return updated;
  });

  return { success: true as const, setting, errors: [] as UserError[] };
}
