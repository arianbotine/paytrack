import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getAccountPermissions } from './accountPermissions.ts';

describe('getAccountPermissions', () => {
  it('grants full operational permissions to OWNER and ADMIN', () => {
    for (const role of ['OWNER', 'ADMIN']) {
      assert.deepEqual(getAccountPermissions(role), {
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canRegisterPayment: true,
        canManageInstallments: true,
      });
    }
  });

  it('allows write and payment actions but blocks account deletion for ACCOUNTANT', () => {
    assert.deepEqual(getAccountPermissions('ACCOUNTANT'), {
      canCreate: true,
      canEdit: true,
      canDelete: false,
      canRegisterPayment: true,
      canManageInstallments: true,
    });
  });

  it('denies all mutating actions for VIEWER', () => {
    assert.deepEqual(getAccountPermissions('VIEWER'), {
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canRegisterPayment: false,
      canManageInstallments: false,
    });
  });

  it('fails closed when role is missing or unknown', () => {
    for (const role of [undefined, null, '', 'UNKNOWN']) {
      assert.deepEqual(getAccountPermissions(role), {
        canCreate: false,
        canEdit: false,
        canDelete: false,
        canRegisterPayment: false,
        canManageInstallments: false,
      });
    }
  });
});
