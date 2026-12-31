// Saves on this device with Dexie and, once signed in, syncs through Dexie Cloud like PPL Tracker does.
// Offers the same small interface the page uses: doc(), collection(), onSnapshot().
import { Dexie, liveQuery } from 'dexie';
import dexieCloud from 'dexie-cloud-addon';

const db = new Dexie('herd-sync', { addons: [dexieCloud] });
db.version(1).stores({ herdDocs: 'id' });
// The same sync database as PPL Tracker, in a table of its own. Public address, not a secret.
db.cloud.configure({ databaseUrl: 'https://zhen328xx.dexie.cloud', requireAuth: false, socialAuth: false, tryUseServiceWorker: false });

const T = db.herdDocs;
const key = p => '#' + p; // '#' makes an id private to the signed-in person
const START = { 'picks/whitetail': { main: [2, 4, 6, 7, 8, 12, 15, 21, 23, 25] } }; // shown until picks are changed; never written
const clone = v => JSON.parse(JSON.stringify(v));
const read = async () => ({ ...START, ...Object.fromEntries((await T.toArray()).map(r => [r.id.slice(1), r.v])) });
const snap = (p, d) => ({ id: p.split('/')[1], exists: p in d, data: () => d[p], metadata: { fromCache: false } });
const listen = (make, next, fail) => { const s = liveQuery(read).subscribe(d => next(make(d)), e => fail?.(e)); return () => s.unsubscribe(); };
const doc = p => ({
  id: p.split('/')[1],
  onSnapshot: (n, e) => listen(d => snap(p, d), n, e),
  set: async v => { await T.put({ id: key(p), v: clone(v) }); },
  delete: async () => { await T.delete(key(p)); },
});
const collection = c => ({
  doc: id => doc(c + '/' + (id || Date.now().toString(36) + Math.random().toString(36).slice(2, 8))),
  onSnapshot: (n, e) => listen(d => ({ docs: Object.keys(d).filter(k => k.startsWith(c + '/')).map(k => snap(k, d)), metadata: { fromCache: false } }), n, e),
});
window.claude = { use: async n => (n == 'db' ? { doc, collection } : null) };
window.backup = {
  text: async () => JSON.stringify({ app: 'herd-tracker', data: await read() }),
  async restore(t) {
    const b = JSON.parse(t), d = b?.data;
    if (b?.app != 'herd-tracker' || !d || typeof d != 'object' || Array.isArray(d)) throw Error('not a backup');
    const rows = Object.entries(d).map(([k, v]) => { if (!/^(picks|visits|zones|tents|kills|greats|prefs)\/[\w-]+$/.test(k) || !v || typeof v != 'object') throw Error('not a backup'); return { id: key(k), v }; });
    await db.transaction('rw', T, async () => { const keep = new Set(rows.map(r => r.id)); await T.bulkDelete((await T.toCollection().primaryKeys()).filter(k => !keep.has(k))); await T.bulkPut(rows); });
  },
};
window.sync = {
  signIn: () => db.cloud.login(),
  signOut: () => db.cloud.logout(),
  watch(f) {
    const go = () => { const u = db.cloud.currentUser.value, s = db.cloud.syncState.value; f({ on: !!u?.isLoggedIn, phase: s?.phase, status: s?.status }); };
    db.cloud.currentUser.subscribe(go); db.cloud.syncState.subscribe(go);
  },
};
navigator.storage?.persist?.();
