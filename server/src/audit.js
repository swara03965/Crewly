import { AuditLog } from './models.js';

export const audit = (actor, action, targetType, targetId, meta) =>
  AuditLog.create({
    actor,
    action,
    targetType,
    targetId: String(targetId),
    meta,
  }).catch((e) => console.error('audit failed', e.message));
