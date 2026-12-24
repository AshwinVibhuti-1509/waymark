/*
 * Checks a deployed (or previewed) site from the outside, as a phone that has never seen it:
 *   node examples/check-release.mjs https://the-production-address/
 */
import { readFileSync } from 'node:fs';

const site = process.argv[2];
if (!site) throw new Error('Usage: node examples/check-release.mjs <site address>');

const project = JSON.parse(readFileSync('src/demo/waymark-demo-project.json', 'utf8'));
const people = project.teams.flatMap((team) => team.members.map((member) => member.displayName));
const eventPath = `events/${project.event.id}.json`;
let failed = false;

const check = (name, ok, detail = '') => {
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
};
const get = async (path) => {
  const response = await fetch(new URL(path, site));
  return { status: response.status, type: response.headers.get('content-type') ?? '', text: await response.text() };
};
const sameJson = (a, b) => {
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b));
  } catch {
    return false;
  }
};

const page = await get('');
check('the page opens without a login', page.status === 200 && page.text.includes('id="root"'), `status ${page.status}`);

const event = await get(eventPath);
check('the public event is served as JSON', event.status === 200 && event.type.includes('json'), `${event.status} ${event.type}`);
check('it is the event in this checkout', sameJson(event.text, readFileSync(`public/${eventPath}`, 'utf8')));
check('it contains no team member', !people.some((name) => event.text.includes(name)));

const missing = await get('events/no-such-event.json');
check('a missing event is not answered with JSON', missing.status === 404 || !missing.type.includes('json'));

const outside = [...page.text.matchAll(/(?:src|href)="(https?:)?\/\/([^/"]+)/g)].map((match) => match[2]);
check('the page needs no other server', outside.length === 0, [...new Set(outside)].join(', '));

const scripts = [...page.text.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map((match) => match[1]);
const code = await Promise.all(scripts.map((path) => get(path)));
check('the page loads its script', code.length > 0 && code.every((script) => script.status === 200));
check('the first download contains no team member', !people.some((name) => code.some((script) => script.text.includes(name))));

process.exitCode = failed ? 1 : 0;
