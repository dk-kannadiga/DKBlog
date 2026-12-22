import { createHash } from 'node:crypto';
import { appendFile, writeFile } from 'node:fs/promises';

const project = 'dkblog-6c5e5';
const endpoint = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents';
const marker = 'preview-revision.txt';

async function query(method, body) {
  const response = await fetch(endpoint + ':' + method, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.FIREBASE_ACCESS_TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw Error(method + ' failed: ' + response.status);
  return response.json();
}

async function revision(collectionId) {
  const from = [{ collectionId }];
  const [latest, counts] = await Promise.all([
    query('runQuery', {structuredQuery: {
      from, select: {fields: [{fieldPath: 'updatedAt'}]},
      orderBy: [{field: {fieldPath: 'updatedAt'}, direction: 'DESCENDING'}],
      limit: 1
    }}),
    query('runAggregationQuery', {structuredAggregationQuery: {
      structuredQuery: {from}, aggregations: [{alias: 'total', count: {}}]
    }})
  ]);
  const count = counts.find(row => row.result)?.result.aggregateFields.total.integerValue;
  if (count == null || !latest.length) throw Error('Incomplete preview revision');
  const last = latest.find(row => row.document)?.document;
  return [collectionId, count, last?.name, last?.updateTime];
}

// Capture before generating HTML so concurrent edits are picked up on the next run.
const inputs = await Promise.all(['posts', 'collections'].map(revision));
const hash = createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
let changed = true;
if (process.env.GITHUB_EVENT_NAME === 'schedule') {
  const response = await fetch('https://' + project + '.web.app/' + marker, {
    headers: {'Cache-Control': 'no-cache'}, signal: AbortSignal.timeout(30000)
  });
  if (!response.ok && response.status !== 404) throw Error('Revision lookup failed: ' + response.status);
  changed = !response.ok || (await response.text()).trim() !== hash;
}
await writeFile(marker, hash + '\n');
await appendFile(process.env.GITHUB_OUTPUT, 'changed=' + changed + '\n');
console.log(changed ? 'Rebuilding public previews.' : 'No changes to articles or collections.');
