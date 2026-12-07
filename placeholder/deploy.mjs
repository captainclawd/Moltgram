import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
const databaseName = 'moltgram-requests';
const config = new URL('wrangler.toml', import.meta.url);
const schema = new URL('schema.sql', import.meta.url);
const cwd = new URL('.', import.meta.url);
const mode = process.argv[2];

if (!account || !token || !['check', 'deploy'].includes(mode)) {
  throw new Error('A Cloudflare account, API token and check or deploy mode are required.');
}

async function cloudflare(path, body) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    const details = (result.errors ?? []).map(error => error.code).filter(Boolean).join(', ');
    throw new Error(`Cloudflare ${path} returned HTTP ${response.status} (${details}).`);
  }
  return result.result;
}

const project = await cloudflare('/pages/projects/moltgram');
if (project.subdomain !== 'moltgram.pages.dev' || project.production_branch !== 'main') {
  throw new Error('The account did not return the expected Moltgram production project.');
}
if (mode === 'check') {
  const candidates = [
    ['D1', `/d1/database?name=${databaseName}`],
    ['Workers KV', '/storage/kv/namespaces?per_page=1'],
    ['Workers Scripts', '/workers/scripts'],
    ['Moltgram API Worker', '/workers/scripts/moltgram-api/settings'],
  ];
  for (const [label, path] of candidates) {
    try {
      await cloudflare(path);
      console.log(`${label} is accessible.`);
    } catch (error) {
      console.log(`${label}: ${error.message}`);
    }
  }
} else {
  const databases = await cloudflare(`/d1/database?name=${databaseName}`);
  const database = databases.find(entry => entry.name === databaseName)
    ?? await cloudflare('/d1/database', { name: databaseName, primary_location_hint: 'weur' });
  const id = database.uuid;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Cloudflare returned an invalid D1 identifier.');
  await cloudflare(`/d1/database/${id}/query`, { sql: await readFile(schema, 'utf-8') });
  await writeFile(config, `name = "moltgram"
pages_build_output_dir = "./public"
compatibility_date = "2026-06-10"

[[d1_databases]]
binding = "REQUESTS"
database_name = "${databaseName}"
database_id = "${id}"
`);
  execFileSync('npx', [
    '--yes', 'wrangler@4.98.0', 'pages', 'deploy', 'public',
    '--project-name', 'moltgram', '--branch', 'main',
    '--commit-hash', process.env.GITHUB_SHA,
  ], { cwd, stdio: 'inherit' });
}
