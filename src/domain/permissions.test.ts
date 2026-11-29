import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAdvanceOrderTo,
  canConfirmOrCancelOrder,
  canFulfillOrder,
  canManageClients,
  canManageCrm,
  canManageImports,
  canManageInventory,
  canManageQuotes,
  canSubmitB2BRfq,
  canViewAuditLogs,
} from './permissions';

test('permissions matrix matches server RBAC policy across all 4 roles', () => {
  // admin
  assert.equal(canManageInventory('admin'), true);
  assert.equal(canManageClients('admin'), true);
  assert.equal(canManageCrm('admin'), true);
  assert.equal(canManageQuotes('admin'), true);
  assert.equal(canConfirmOrCancelOrder('admin'), true);
  assert.equal(canFulfillOrder('admin'), true);
  assert.equal(canAdvanceOrderTo('admin', 'Despachado'), true);
  assert.equal(canManageImports('admin'), true);
  assert.equal(canSubmitB2BRfq('admin'), true);
  assert.equal(canViewAuditLogs('admin'), true);

  // comercial
  assert.equal(canManageInventory('comercial'), false);
  assert.equal(canManageClients('comercial'), true);
  assert.equal(canManageCrm('comercial'), true);
  assert.equal(canManageQuotes('comercial'), true);
  assert.equal(canConfirmOrCancelOrder('comercial'), true);
  assert.equal(canFulfillOrder('comercial'), false);
  assert.equal(canAdvanceOrderTo('comercial', 'Confirmado'), true);
  assert.equal(canAdvanceOrderTo('comercial', 'Cancelado'), true);
  assert.equal(canAdvanceOrderTo('comercial', 'Preparación'), false);
  assert.equal(canAdvanceOrderTo('comercial', 'Despachado'), false);
  assert.equal(canAdvanceOrderTo('comercial', 'Entregado'), false);
  assert.equal(canManageImports('comercial'), false);
  assert.equal(canSubmitB2BRfq('comercial'), true);
  assert.equal(canViewAuditLogs('comercial'), false);

  // logistica
  assert.equal(canManageInventory('logistica'), true);
  assert.equal(canManageClients('logistica'), false);
  assert.equal(canManageCrm('logistica'), false);
  assert.equal(canManageQuotes('logistica'), false);
  assert.equal(canConfirmOrCancelOrder('logistica'), true);
  assert.equal(canFulfillOrder('logistica'), true);
  assert.equal(canAdvanceOrderTo('logistica', 'Despachado'), true);
  assert.equal(canManageImports('logistica'), true);
  assert.equal(canSubmitB2BRfq('logistica'), false);
  assert.equal(canViewAuditLogs('logistica'), false);

  // cliente_b2b & undefined
  assert.equal(canManageInventory('cliente_b2b'), false);
  assert.equal(canManageClients('cliente_b2b'), false);
  assert.equal(canManageCrm('cliente_b2b'), false);
  assert.equal(canManageQuotes('cliente_b2b'), false);
  assert.equal(canConfirmOrCancelOrder('cliente_b2b'), false);
  assert.equal(canFulfillOrder('cliente_b2b'), false);
  assert.equal(canManageImports('cliente_b2b'), false);
  assert.equal(canSubmitB2BRfq('cliente_b2b'), true);
  assert.equal(canViewAuditLogs('cliente_b2b'), false);
  assert.equal(canViewAuditLogs(undefined), false);
});
