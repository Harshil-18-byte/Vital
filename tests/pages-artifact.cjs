'use strict';

const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const test = require('node:test');
const { waitForPagesArtifact } = require('../scripts/wait-pages-artifact.cjs');

const name = 'vital-pages-4-2';
const expired = { name, id: 12, expired: true };
const prior = { name, id: 19, expired: false };
const current = { name, id: 20, expired: false };

async function verify({ responses, expectedError, requests }) {
  let calls = 0;
  const observed = [];
  const server = createServer((request, response) => {
    observed.push([request.url, request.headers.authorization]);
    const [status, fields] = responses[calls++] ?? [500, {}];
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(fields));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const check = waitForPagesArtifact({
      api: `http://127.0.0.1:${server.address().port}`,
      repository: 'local/test', runId: '4', artifactId: '20',
      name, token: 'test-fixture', attempts: 3, interval: 0,
    });
    if (expectedError) await assert.rejects(check, expectedError);
    else await check;
    assert.equal(calls, requests);
    assert.deepEqual(observed, Array.from({ length: requests }, () => [
      '/repos/local/test/actions/runs/4/artifacts?name=vital-pages-4-2', 'Bearer test-fixture',
    ]));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('waits for the exact current upload after initially empty or older results', async () => {
  await verify({
    responses: [[200, { artifacts: [] }], [200, { artifacts: [prior] }],
      [200, { artifacts: [expired, current] }]], requests: 3,
  });
});

test('stops before deployment if the upload never appears', async () => {
  await verify({
    responses: [[404, {}], [503, {}], [200, { artifacts: [expired] }]],
    expectedError: /never became visible/, requests: 3,
  });
});

test('fails immediately on authorization or ambiguous artifact results', async () => {
  await verify({ responses: [[403, {}]], expectedError: /HTTP 403/, requests: 1 });
  await verify({
    responses: [[200, { artifacts: [prior, current] }]],
    expectedError: /Multiple current artifact records/, requests: 1,
  });
});
