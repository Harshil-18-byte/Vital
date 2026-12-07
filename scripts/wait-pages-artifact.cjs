'use strict';

const { setTimeout: delay } = require('node:timers/promises');

async function waitForPagesArtifact({ api, repository, runId, artifactId, name, token,
  attempts = 12, interval = 3000 }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !/^\d+$/.test(runId || '') ||
      !/^\d+$/.test(artifactId || '') || !name || !token) {
    throw new Error('Missing or invalid GitHub Pages artifact metadata.');
  }
  const url = new URL(api);
  url.pathname = url.pathname.replace(/\/$/, '') + `/repos/${repository}/actions/runs/${runId}/artifacts`;
  url.search = new URLSearchParams({ name }).toString();
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const response = await fetch(url, {
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) {
      const { artifacts } = await response.json();
      if (!Array.isArray(artifacts)) throw new Error('Unexpected GitHub artifact response.');
      const candidates = artifacts.filter(entry => entry.name === name && entry.expired === false);
      if (candidates.length > 1) throw new Error('Multiple current artifact records have this name.');
      if (candidates.length === 1 && String(candidates[0].id) === artifactId) return;
    } else if (![404, 502, 503, 504].includes(response.status)) {
      throw new Error(`GitHub artifact lookup failed (HTTP ${response.status}).`);
    }
    if (attempt < attempts) await delay(interval);
  }
  throw new Error('The uploaded Pages artifact never became visible to this workflow.');
}

module.exports = { waitForPagesArtifact };

if (require.main === module) {
  const env = process.env;
  waitForPagesArtifact({
    api: env.GITHUB_API_URL,
    repository: env.GITHUB_REPOSITORY,
    runId: env.GITHUB_RUN_ID,
    artifactId: env.PAGES_ARTIFACT_ID,
    name: env.PAGES_ARTIFACT_NAME,
    token: env.GH_TOKEN,
  }).then(() => console.log('Verified the uploaded Pages artifact is visible.'))
    .catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
