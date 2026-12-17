// Run only on the trusted GitHub runner. Never log private drafts or credentials.
const project = 'dkblog-6c5e5';
const base = 'projects/' + project + '/databases/(default)/documents';
const headers = { Authorization: 'Bearer ' + process.env.FIREBASE_ACCESS_TOKEN, 'Content-Type': 'application/json' };
async function post(url, data) {
  // Only reads use IAM. Writes go through the exact-match Firestore rules.
  const response = await fetch(url, { method: 'POST',
    headers: url.endsWith(':runQuery') ? headers : {'Content-Type':'application/json'},
    body: JSON.stringify(data) });
  if (!response.ok) throw Error('Scheduler request failed (' + response.status + ')');
  return response.json();
}
const api = 'https://firestore.googleapis.com/v1/' + base;
const now = new Date();
const due = await post(api + ':runQuery', { structuredQuery: {
  from: [{ collectionId: 'scheduledPosts' }],
  where: { fieldFilter: { field: { fieldPath: 'publishAt' }, op: 'LESS_THAN_OR_EQUAL',
    value: { timestampValue: now.toISOString() } } },
  limit: 20
}});
let count = 0;
for (const { document: draft } of due) {
  if (!draft) continue;
  const id = draft.name.split('/').at(-1);
  const fields = draft.fields.article?.mapValue?.fields;
  if (!/^\d+$/.test(id) || fields?.id?.integerValue !== id || !fields.title?.stringValue ||
      !fields.body?.stringValue || !(Date.parse(draft.fields.publishAt.timestampValue) <= now.getTime())) {
    throw Error('Invalid scheduled article. Review scheduled posts in Admin.');
  }
  // A cancellation or an existing article prevents both writes.
  await post(api + ':commit', { writes: [
    { update: { name: base + '/posts/' + id, fields }, currentDocument: { exists: false } },
    { delete: draft.name, currentDocument: { updateTime: draft.updateTime } }
  ]});
  count++;
}
console.log('Published ' + count + ' scheduled articles.');
