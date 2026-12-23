// Runs workflow.ts without a browser. Vite only translates the TypeScript.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const local = (name) => fileURLToPath(new URL(name, import.meta.url));
const { module } = await runnerImport(local('./workflow.ts'), { configFile: false, logLevel: 'error' });
const text = readFileSync(process.argv[2] ?? local('./sample-project.json'), 'utf8');
process.exitCode = module.runWorkflow(text, console.log) ? 0 : 1;
