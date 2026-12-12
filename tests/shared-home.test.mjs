import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source = await readFile(new URL('../src/sharedHome.ts', import.meta.url), 'utf8');
const compiled = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
const geometry = ts.transpile(await readFile(new URL('../src/planGeometry.ts', import.meta.url), 'utf8'), { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
const architecture = ts.transpile(await readFile(new URL('../src/architecture.ts', import.meta.url), 'utf8'), { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }).replace("'./planGeometry'",`'data:text/javascript;base64,${Buffer.from(geometry).toString('base64')}'`);
const validation = ts.transpile(await readFile(new URL('../src/planValidation.ts', import.meta.url), 'utf8'), { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
const dataUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const architectureUrl = dataUrl(architecture);
const validationUrl = dataUrl(validation);
const { apartmentPlan } = await import(architectureUrl);

async function load(env, client) {
  const key = `sharedHomeTest_${randomUUID()}`;
  globalThis[key] = client;
  const code = compiled
    .replace("import { createClient } from '@supabase/supabase-js';", `const createClient = () => globalThis[${JSON.stringify(key)}];`)
    .replace("'./planValidation'", JSON.stringify(validationUrl))
    .replace('import.meta.env', JSON.stringify(env));
  const api = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  return { api, cleanup: () => delete globalThis[key] };
}

const configured = { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_ANON_KEY: 'public-key' };

test('missing configuration fails explicitly without a local fallback', async () => {
  const { api, cleanup } = await load({}, null);
  try {
    assert.equal(api.supabaseConfigured, false);
    await assert.rejects(api.getSession(), /not configured/);
    assert.throws(() => api.onAuthChange(() => {}), /not configured/);
  } finally { cleanup(); }
});

test('auth returns sessions, propagates errors, and unsubscribes', async () => {
  const session = { access_token: 'session' };
  const failure = new Error('bad credentials');
  let handler;
  let unsubscribed = false;
  const client = { auth: {
    getSession: async () => ({ data: { session }, error: null }),
    signInWithPassword: async () => ({ data: {}, error: failure }),
    signUp: async () => ({ data: { session: null }, error: null }),
    signOut: async () => ({ error: null }),
    onAuthStateChange: callback => {
      handler = callback;
      return { data: { subscription: { unsubscribe: () => { unsubscribed = true; } } } };
    },
  } };
  const { api, cleanup } = await load(configured, client);
  try {
    assert.equal(api.supabaseConfigured, true);
    assert.equal(await api.getSession(), session);
    assert.equal(await api.signUp('a@example.com', 'password'), null);
    await assert.rejects(api.signIn('a@example.com', 'wrong'), error => error === failure);
    let seen;
    const unsubscribe = api.onAuthChange(value => { seen = value; });
    handler('SIGNED_IN', session);
    assert.equal(seen, session);
    handler('SIGNED_OUT', null);
    assert.equal(seen, null);
    unsubscribe();
    assert.equal(unsubscribed, true);
    await api.signOut();
  } finally { cleanup(); }
});

test('home operations use the scoped RPCs and preserve server errors', async () => {
  const calls = [];
  const home = { id: randomUUID(), name: 'Home' };
  const failure = new Error('invalid invitation');
  const client = { rpc: async (name, args) => {
    calls.push([name, args]);
    if (name === 'create_home_invite') return { data: 'token', error: null };
    if (name === 'join_home' && args.invite_token === 'bad') return { data: null, error: failure };
    return { data: home, error: null };
  } };
  const { api, cleanup } = await load(configured, client);
  try {
    assert.deepEqual(await api.createHome('Home',apartmentPlan), home);
    assert.equal(await api.createInvite(home.id), 'token');
    assert.deepEqual(await api.joinHome('token'), home);
    await assert.rejects(api.joinHome('bad'), error => error === failure);
    assert.deepEqual(calls, [
      ['create_home_with_plan', { home_name: 'Home', home_plan: apartmentPlan }],
      ['create_home_invite', { target_home_id: home.id }],
      ['join_home', { invite_token: 'token' }],
      ['join_home', { invite_token: 'bad' }],
    ]);
  } finally { cleanup(); }
});

test('home plans load saved geometry and reject invalid or unsupported data', async () => {
  const saved = structuredClone(apartmentPlan);
  saved.rooms[0].width = 6.25;
  let plan = saved;
  const calls = [];
  const client = { from: table => {
    assert.equal(table, 'homes');
    return {
      select: columns => {
        assert.equal(columns, 'plan');
        return {eq: (column, id) => {
          calls.push([column, id]);
          return {single: async () => ({data: {plan}, error: null})};
        }};
      },
    };
  }};
  const {api,cleanup}=await load(configured,client);
  try {
    assert.deepEqual(await api.getHomePlan('home-1'),saved);
    assert.deepEqual(calls,[['id','home-1']]);
    plan=null;
    assert.equal(await api.getHomePlan('home-1'),null);
    plan={...saved,version:2};
    await assert.rejects(api.getHomePlan('home-1'),/invalid or unsupported/);
    plan={...saved,walls:[{x:0,z:0,length:1,axis:'bad'}]};
    await assert.rejects(api.getHomePlan('home-1'),/invalid or unsupported/);
    plan={...saved,rooms:[{...saved.rooms[0],width:-1}]};
    await assert.rejects(api.getHomePlan('home-1'),/invalid or unsupported/);
  } finally {cleanup()}
});

test('missing plan migration reports an actionable error', async () => {
  const client={rpc:async()=>({data:null,error:{code:'PGRST202',message:'function not found'}})};
  const {api,cleanup}=await load(configured,client);
  try {await assert.rejects(api.createHome('Home',apartmentPlan),/PGRST202.*function not found/)}
  finally {cleanup()}
});

test('database column errors retain the specific server message',async()=>{
  const client={rpc:async()=>({data:null,error:{code:'42703',message:'column \"plan\" does not exist'}})};
  const {api,cleanup}=await load(configured,client);
  try{await assert.rejects(api.claimPendingPlan(),/42703.*column "plan" does not exist/)}
  finally{cleanup()}
});

test('one-time import uses account-scoped RPCs without a user-supplied identity',async()=>{
  const calls=[];
  const home={id:randomUUID(),name:'Imported'};
  const client={rpc:async (...args)=>{calls.push(args);return {data:args[0]==='has_pending_plan'?true:home,error:null}}};
  const {api,cleanup}=await load(configured,client);
  try{
    assert.equal(await api.hasPendingPlan(),true);
    assert.deepEqual(await api.claimPendingPlan(),home);
    assert.deepEqual(calls,[['has_pending_plan'],['claim_pending_plan']]);
  }finally{cleanup()}
});

test('adding a plan to an existing home uses the owner-only initialization RPC', async () => {
  const calls=[];
  const client={rpc:async (...args)=>{calls.push(args);return {error:null}}};
  const {api,cleanup}=await load(configured,client);
  try {
    await api.saveInitialHomePlan('home-1',apartmentPlan);
    assert.deepEqual(calls,[['save_initial_home_plan',{target_home_id:'home-1',home_plan:apartmentPlan}]]);
  } finally {cleanup()}
});

test('listHomes returns visible homes and propagates query errors', async () => {
  const homes = [{ id: randomUUID(), name: 'Home' }];
  const failure = new Error('not authorized');
  let error = null;
  const client = { from: table => {
    assert.equal(table, 'homes');
    return { select: columns => {
      assert.equal(columns, 'id, name');
      return { order: async column => {
        assert.equal(column, 'name');
        return { data: error ? null : homes, error };
      } };
    } };
  } };
  const { api, cleanup } = await load(configured, client);
  try {
    assert.deepEqual(await api.listHomes(), homes);
    error = failure;
    await assert.rejects(api.listHomes(), value => value === failure);
  } finally { cleanup(); }
});

test('furniture maps database columns and scopes reads and deletes to the home', async () => {
  const homeId = randomUUID();
  const id = randomUUID();
  const row = { id, home_id: homeId, name: 'Chair', source_url: null, width: 1, height: 2, depth: 3, x: -1, z: 4, rotation: 0.5 };
  const item = { id, homeId, name: 'Chair', sourceUrl: null, width: 1, height: 2, depth: 3, x: -1, z: 4, rotation: 0.5 };
  const calls = [];
  let missing = false;
  const client = { from: table => {
    calls.push(['from', table]);
    const query = {
      select: columns => { calls.push(['select', columns]); return query; },
      eq: (column, value) => { calls.push(['eq', column, value]); return query; },
      order: async () => ({ data: [row], error: null }),
      upsert: async value => { calls.push(['upsert', value]); return { error: null }; },
      delete: () => query,
      maybeSingle: async () => ({ data: missing ? null : { id }, error: null }),
    };
    return query;
  } };
  const { api, cleanup } = await load(configured, client);
  try {
    assert.deepEqual(await api.listFurniture(homeId), [item]);
    assert.ok(calls.some(call => call[0] === 'eq' && call[1] === 'home_id' && call[2] === homeId));
    await api.saveFurniture(item);
    assert.deepEqual(calls.find(call => call[0] === 'upsert')[1], row);
    calls.length = 0;
    await api.deleteFurniture(homeId, id);
    assert.deepEqual(calls.filter(call => call[0] === 'eq'), [['eq', 'home_id', homeId], ['eq', 'id', id]]);
    missing = true;
    await assert.rejects(api.deleteFurniture(homeId, id), /not found or not accessible/);
  } finally { cleanup(); }
});
