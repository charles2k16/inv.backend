import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';

export async function listKycDocuments(status?: string) {
  return prisma.kycDocument.findMany({
    where: status ? { status: status as any } : {},
    include: { user: true },
    orderBy: { submittedAt: 'desc' },
    take: 200,
  });
}

export async function approveKyc(adminId: string, documentId: string) {
  const doc = await prisma.kycDocument.findUnique({ where: { id: documentId } });
  if (!doc) return { success: false as const, document: null, errors: [{ code: 'NOT_FOUND', message: 'KYC document not found.' }] };
  if (doc.status !== 'PENDING') {
    return { success: false as const, document: doc, errors: [{ code: 'ALREADY_REVIEWED', message: 'This document has already been reviewed.' }] };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const document = await tx.kycDocument.update({
      where: { id: documentId },
      data: { status: 'APPROVED', reviewedById: adminId, reviewedAt: new Date(), rejectionReason: null },
      include: { user: true },
    });
    await tx.user.update({ where: { id: doc.userId }, data: { kycStatus: 'APPROVED' } });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'kyc.approve',
        entityType: 'KycDocument',
        entityId: documentId,
        beforeState: { status: 'PENDING' },
        afterState: { status: 'APPROVED' },
      },
    });
    return document;
  });

  return { success: true as const, document: updated, errors: [] as UserError[] };
}

export async function rejectKyc(adminId: string, documentId: string, reason: string) {
  const doc = await prisma.kycDocument.findUnique({ where: { id: documentId } });
  if (!doc) return { success: false as const, document: null, errors: [{ code: 'NOT_FOUND', message: 'KYC document not found.' }] };
  if (doc.status !== 'PENDING') {
    return { success: false as const, document: doc, errors: [{ code: 'ALREADY_REVIEWED', message: 'This document has already been reviewed.' }] };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const document = await tx.kycDocument.update({
      where: { id: documentId },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: new Date(), rejectionReason: reason },
      include: { user: true },
    });
    await tx.user.update({ where: { id: doc.userId }, data: { kycStatus: 'REJECTED' } });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'kyc.reject',
        entityType: 'KycDocument',
        entityId: documentId,
        beforeState: { status: 'PENDING' },
        afterState: { status: 'REJECTED', reason },
      },
    });
    return document;
  });

  return { success: true as const, document: updated, errors: [] as UserError[] };
}
