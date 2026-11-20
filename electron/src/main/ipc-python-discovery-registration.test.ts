// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it('does not register local Python discovery or pip-repair IPC handlers in the Nimi fork', () => {
  const source = readFileSync(resolve(__dirname, 'ipc.ts'), 'utf8');
  for (const name of [
    'backendGetPythonRuntime',
    'backendChoosePythonRuntime',
    'backendUseManagedPython',
    'backendDiscoverPythonRuntimes',
    'backendUseDiscoveredPythonRuntime',
    'backendConfirmPythonRuntime',
    'backendPlanPythonRepair',
    'backendInstallPythonRepair',
  ]) {
    expect(source.match(new RegExp(`handle\\(CHANNELS\\.${name}\\b`, 'g')) ?? [], name).toHaveLength(0);
  }
});
