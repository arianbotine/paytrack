import { test as teardown } from '@playwright/test';
import { FULL_STACK_STATE_PATH } from './constants.ts';
import {
  readJsonState,
  removeFileIfExists,
  terminateProcess,
} from './process-utils.ts';

teardown('stop full-stack environment', async () => {
  const state = readJsonState<{ pid: number }>(FULL_STACK_STATE_PATH);
  if (state?.pid) {
    await terminateProcess(state.pid, 25_000);
  }
  removeFileIfExists(FULL_STACK_STATE_PATH);
});
