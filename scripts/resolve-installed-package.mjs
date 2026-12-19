import { resolve } from 'node:path';

export function resolveInstalledPackageRoot(projectDirectory = process.cwd()) {
  return resolve(projectDirectory, 'node_modules', 'ai-qa-inbox');
}
