import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const FRONTEND_ROOT = path.resolve(currentDir, '../..');
export const REPO_ROOT = path.resolve(FRONTEND_ROOT, '..');
export const BACKEND_ROOT = path.resolve(REPO_ROOT, 'backend');

export const E2E_PORTS = {
  backend: 3100,
  frontendFullStack: 5174,
  frontendMocked: 5175,
  mockedApi: 3199,
} as const;

export const E2E_URLS = {
  backend: `http://127.0.0.1:${E2E_PORTS.backend}`,
  backendApi: `http://127.0.0.1:${E2E_PORTS.backend}/api`,
  backendHealth: `http://127.0.0.1:${E2E_PORTS.backend}/api/health`,
  frontendFullStack: `http://127.0.0.1:${E2E_PORTS.frontendFullStack}`,
  frontendMocked: `http://127.0.0.1:${E2E_PORTS.frontendMocked}`,
  mockedApi: `http://127.0.0.1:${E2E_PORTS.mockedApi}`,
} as const;

export const RUNTIME_STATE_DIR = path.resolve(
  FRONTEND_ROOT,
  'e2e/.runtime-state'
);
export const AUTH_DIR = path.resolve(FRONTEND_ROOT, 'e2e/.auth');
export const STANDARD_AUTH_STATE_PATH = path.resolve(
  AUTH_DIR,
  'standard-user.json'
);
export const MOCKED_STATE_PATH = path.resolve(RUNTIME_STATE_DIR, 'mocked.json');
export const FULL_STACK_STATE_PATH = path.resolve(
  RUNTIME_STATE_DIR,
  'full-stack.json'
);

export const E2E_ORGS = {
  alpha: {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Org Alpha',
    document: '11222333000181',
  },
  beta: {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Org Beta',
    document: '22333444000192',
  },
} as const;

export const E2E_USERS = {
  standard: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'e2e.user@paytrack.test',
    password: 'E2ePassword123!',
    name: 'Usuário E2E',
  },
  admin: {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'e2e.admin@paytrack.test',
    password: 'E2eAdminPassword123!',
    name: 'Admin E2E',
  },
} as const;
