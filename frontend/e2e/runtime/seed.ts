import { createRequire } from 'node:module';
import path from 'node:path';
import { Client } from 'pg';
import { BACKEND_ROOT, E2E_ORGS, E2E_USERS } from './constants.ts';

const backendRequire = createRequire(
  path.resolve(BACKEND_ROOT, 'package.json')
);
const bcrypt = backendRequire('bcryptjs') as {
  hash: (value: string, rounds: number) => Promise<string>;
};

export async function seedE2EDatabase(databaseUrl: string): Promise<void> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    const standardHash = await bcrypt.hash(E2E_USERS.standard.password, 10);
    const adminHash = await bcrypt.hash(E2E_USERS.admin.password, 10);

    await client.query(
      `
      INSERT INTO system_settings (id, created_at, updated_at)
      VALUES ('global', NOW(), NOW())
      ON CONFLICT (id) DO NOTHING
      `
    );

    await client.query(
      `
      INSERT INTO organizations (id, name, document, "isActive", created_at, updated_at)
      VALUES
        ($1, $2, $3, true, NOW(), NOW()),
        ($4, $5, $6, true, NOW(), NOW())
      ON CONFLICT (id) DO NOTHING
      `,
      [
        E2E_ORGS.alpha.id,
        E2E_ORGS.alpha.name,
        E2E_ORGS.alpha.document,
        E2E_ORGS.beta.id,
        E2E_ORGS.beta.name,
        E2E_ORGS.beta.document,
      ]
    );

    await client.query(
      `
      INSERT INTO users (id, email, password, name, is_system_admin, is_active, created_at, updated_at)
      VALUES
        ($1, $2, $3, $4, false, true, NOW(), NOW()),
        ($5, $6, $7, $8, true, true, NOW(), NOW())
      ON CONFLICT (id) DO NOTHING
      `,
      [
        E2E_USERS.standard.id,
        E2E_USERS.standard.email,
        standardHash,
        E2E_USERS.standard.name,
        E2E_USERS.admin.id,
        E2E_USERS.admin.email,
        adminHash,
        E2E_USERS.admin.name,
      ]
    );

    await client.query(
      `
      INSERT INTO user_organizations (id, user_id, organization_id, role, is_active, created_at, updated_at)
      VALUES
        ('33333333-3333-4333-8333-333333333331', $1, $2, 'OWNER', true, NOW(), NOW()),
        ('33333333-3333-4333-8333-333333333332', $1, $3, 'OWNER', true, NOW(), NOW()),
        ('33333333-3333-4333-8333-333333333333', $4, $2, 'OWNER', true, NOW(), NOW())
      ON CONFLICT (user_id, organization_id) DO NOTHING
      `,
      [
        E2E_USERS.standard.id,
        E2E_ORGS.alpha.id,
        E2E_ORGS.beta.id,
        E2E_USERS.admin.id,
      ]
    );
  } finally {
    await client.end();
  }
}
