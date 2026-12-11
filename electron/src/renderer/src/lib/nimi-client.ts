import { getNimiShell } from '@nimiplatform/app-shell';

export function getNimiClient() {
  const client = getNimiShell()?.scope?.client;
  if (!client) throw new Error('Nimi runtime session unavailable');
  return client;
}
