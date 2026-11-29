import type { OrderStatus, UserRole } from '../types/domain';

export function canManageInventory(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'logistica';
}

export function canManageClients(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'comercial';
}

export function canManageCrm(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'comercial';
}

export function canManageQuotes(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'comercial';
}

export function canConfirmOrCancelOrder(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'comercial' || role === 'logistica';
}

export function canFulfillOrder(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'logistica';
}

export function canAdvanceOrderTo(role: UserRole | undefined, targetStatus: OrderStatus): boolean {
  if (targetStatus === 'Confirmado' || targetStatus === 'Cancelado') {
    return canConfirmOrCancelOrder(role);
  }
  if (targetStatus === 'Preparación' || targetStatus === 'Despachado' || targetStatus === 'Entregado') {
    return canFulfillOrder(role);
  }
  return false;
}

export function canManageImports(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'logistica';
}

export function canSubmitB2BRfq(role: UserRole | undefined): boolean {
  return role === 'cliente_b2b' || role === 'admin' || role === 'comercial';
}

export function canViewAuditLogs(role: UserRole | undefined): boolean {
  return role === 'admin';
}
