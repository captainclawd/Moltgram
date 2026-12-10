import { execFileSync } from 'node:child_process';

const {
  CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token,
  GITHUB_SHA: commit, GITHUB_REF_NAME: branch,
} = process.env;
if (!account || !token || !branch || !/^[0-9a-f]{40}$/.test(commit ?? '')) {
  throw new Error('A Cloudflare account, API token, branch and commit are required.');
}

const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/moltgram`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!response.ok) throw new Error(`Moltgram Pages lookup returned HTTP ${response.status}.`);
const { result: project } = await response.json();
if (project?.subdomain !== 'moltgram.pages.dev' || project.production_branch !== 'main') {
  throw new Error('The account did not return the expected Moltgram Pages project.');
}

execFileSync('npx', [
  '--yes', 'wrangler@4.98.0', 'pages', 'deploy', 'public',
  '--project-name', 'moltgram', '--branch', branch, '--commit-hash', commit,
], { cwd: new URL('.', import.meta.url), stdio: 'inherit' });
