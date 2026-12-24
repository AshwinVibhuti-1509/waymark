// node examples/campus/convert.mjs <folder>: reads places.csv, connections.csv and details.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const folder = process.argv[2];
if (!folder) throw new Error('Usage: node examples/campus/convert.mjs <folder>');
const read = (name) => readFileSync(join(folder, name), 'utf8');
const script = fileURLToPath(new URL('./convert.ts', import.meta.url));
const { module } = await runnerImport(script, { configFile: false, logLevel: 'error' });
const { files } = module.convertCampus(
  {
    places: read('places.csv'),
    connections: read('connections.csv'),
    // The drawn course of each connection, if the folder has a map of its own.
    ...(existsSync(join(folder, 'geometry.json')) && { courses: JSON.parse(read('geometry.json')).courses }),
  },
  JSON.parse(read('details.json')),
  console.log,
);
for (const [name, content] of files) {
  writeFileSync(join(folder, name), content);
  console.log(`Wrote ${join(folder, name)}`);
}
process.exitCode = files.length > 0 ? 0 : 1;
