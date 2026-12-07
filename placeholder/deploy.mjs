import { execFileSync } from 'node:child_process';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, GITHUB_SHA: commit } = process.env;
const mode = process.argv[2];
const cwd = new URL('.', import.meta.url);

if (!account || !token || !['prepare-storage', 'deploy'].includes(mode)) {
  throw new Error('A Cloudflare account, API token and deployment mode are required.');
}
if (mode === 'deploy' && !/^[0-9a-f]{40}$/.test(commit ?? '')) {
  throw new Error('The production deployment requires a Git commit.');
}

const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/moltgram`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!response.ok) throw new Error(`Moltgram Pages lookup returned HTTP ${response.status}.`);
const { result: project } = await response.json();
if (project?.subdomain !== 'moltgram.pages.dev' || project.production_branch !== 'main') {
  throw new Error('The account did not return the expected Moltgram production project.');
}

execFileSync('npx', [
  '--yes', 'wrangler@4.98.0', 'deploy', '--config', 'storage/wrangler.toml',
], { cwd, stdio: 'inherit' });

if (mode === 'deploy') {
  execFileSync('npx', [
    '--yes', 'wrangler@4.98.0', 'pages', 'deploy', 'public',
    '--project-name', 'moltgram', '--branch', 'main', '--commit-hash', commit,
  ], { cwd, stdio: 'inherit' });
}
