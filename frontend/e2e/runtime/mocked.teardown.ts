import { test as teardown } from '@playwright/test';
import { MOCKED_STATE_PATH } from './constants.ts';
import {
  readJsonState,
  removeFileIfExists,
  terminateProcess,
} from './process-utils.ts';

teardown('stop mocked vite server', async () => {
  const state = readJsonState<{ pid: number }>(MOCKED_STATE_PATH);
  if (state?.pid) {
    await terminateProcess(state.pid);
  }
  removeFileIfExists(MOCKED_STATE_PATH);
});
