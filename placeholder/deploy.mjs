import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GITHUB_SHA: commit } = process.env;
const mode = process.argv[2];
const cwd = new URL('.', import.meta.url);
const worker = 'moltgram-requests';

if (!account || !token || !['prepare-storage', 'deploy'].includes(mode)) {
  throw new Error('A Cloudflare account, API token and deployment mode are required.');
}
if (mode === 'deploy' && !/^[0-9a-f]{40}$/.test(commit ?? '')) {
  throw new Error('The production deployment requires a Git commit.');
}

async function cloudflare(path, options = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    const codes = (data.errors ?? []).map(error => error.code).filter(Boolean).join(', ');
    throw new Error(`Cloudflare ${path} returned HTTP ${response.status} (${codes}).`);
  }
  return data.result;
}

const project = await cloudflare('/pages/projects/moltgram');
if (project?.subdomain !== 'moltgram.pages.dev' || project.production_branch !== 'main') {
  throw new Error('The account did not return the expected Moltgram production project.');
}

const scripts = await cloudflare('/workers/scripts');
const existing = scripts.find(script => script.id === worker);
if (existing && existing.migration_tag !== 'v1') {
  throw new Error('The Worker exists with an unexpected migration tag.');
}
if (!existing) {
  const parts = new FormData();
  parts.set('metadata', new Blob([JSON.stringify({
    main_module: 'index.js',
    compatibility_date: '2026-06-10',
    migrations: { new_tag: 'v1', steps: [{ new_sqlite_classes: ['RequestInbox'] }] },
  })], { type: 'application/json' }));
  parts.set('index.js', new Blob([await readFile(new URL('storage/index.js', import.meta.url))], {
    type: 'application/javascript+module',
  }), 'index.js');
  await cloudflare(`/workers/scripts/${worker}`, { method: 'PUT', body: parts });
  console.log('Created the Moltgram request storage Worker.');
}

if (mode === 'deploy') {
  execFileSync('npx', [
    '--yes', 'wrangler@4.98.0', 'pages', 'deploy', 'public',
    '--project-name', 'moltgram', '--branch', 'main', '--commit-hash', commit,
  ], { cwd, stdio: 'inherit' });
}
