import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { Furniture } from './furnitureTypes';
import type {ApartmentPlan} from './planTypes';
import {isApartmentPlan} from './planValidation';

export type Home = { id: string; name: string };

function planError(error:{code:string;message:string}):never {
  if(['42703','PGRST202','PGRST204'].includes(error.code)){
    throw new Error(`Database setup may be incomplete (${error.code}): ${error.message} Check the plan migrations and Supabase schema cache.`);
  }
  throw error;
}

type FurnitureRow = {
  id: string;
  home_id: string;
  name: string;
  source_url: string | null;
  width: number;
  height: number;
  depth: number;
  x: number;
  z: number;
  rotation: number;
};

const env = (import.meta as ImportMeta & {
  readonly env?: { readonly VITE_SUPABASE_URL?: string; readonly VITE_SUPABASE_ANON_KEY?: string };
}).env;
const url = env?.VITE_SUPABASE_URL?.trim();
const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim();
export const supabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | undefined;
function getClient(): SupabaseClient {
  if (!url || !anonKey) {
    throw new Error('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return client ??= createClient(url, anonKey);
}

export async function getSession(): Promise<Session | null> {
  const { data, error } = await getClient().auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthChange(callback: (session: Session | null) => void): () => void {
  const { data } = getClient().auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

export async function signIn(email: string, password: string): Promise<Session> {
  const { data, error } = await getClient().auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data.session) throw new Error('Sign-in did not return a session.');
  return data.session;
}

/** Returns null when email confirmation is required before a session is issued. */
export async function signUp(email: string, password: string): Promise<Session | null> {
  const { data, error } = await getClient().auth.signUp({ email, password });
  if (error) throw error;
  return data.session;
}

export async function signOut(): Promise<void> {
  const { error } = await getClient().auth.signOut();
  if (error) throw error;
}

export async function listHomes(): Promise<Home[]> {
  const { data, error } = await getClient().from('homes').select('id, name').order('name');
  if (error) throw error;
  return data as Home[];
}

export async function createHome(name: string,plan:ApartmentPlan): Promise<Home> {
  if(!isApartmentPlan(plan))throw new Error('The apartment plan is invalid.');
  const { data, error } = await getClient().rpc('create_home_with_plan', { home_name: name, home_plan: plan });
  if (error) planError(error);
  return data as Home;
}

export async function getHomePlan(homeId:string):Promise<ApartmentPlan|null> {
  const {data,error}=await getClient().from('homes').select('plan').eq('id',homeId).single();
  if(error)planError(error);
  if(data.plan===null)return null;
  if(!isApartmentPlan(data.plan))throw new Error('This home contains an invalid or unsupported apartment plan.');
  return data.plan;
}

export async function saveInitialHomePlan(homeId:string,plan:ApartmentPlan):Promise<void> {
  if(!isApartmentPlan(plan))throw new Error('The apartment plan is invalid.');
  const {error}=await getClient().rpc('save_initial_home_plan',{target_home_id:homeId,home_plan:plan});
  if(error)planError(error);
}

export async function hasPendingPlan():Promise<boolean> {
  const {data,error}=await getClient().rpc('has_pending_plan');
  if(error)planError(error);
  return data===true;
}

export async function claimPendingPlan():Promise<Home> {
  const {data,error}=await getClient().rpc('claim_pending_plan');
  if(error)planError(error);
  return data as Home;
}

/** Creates a single-use invitation valid for seven days. Treat the token as a secret. */
export async function createInvite(homeId: string): Promise<string> {
  const { data, error } = await getClient().rpc('create_home_invite', { target_home_id: homeId });
  if (error) throw error;
  return data as string;
}

export async function joinHome(token: string): Promise<Home> {
  const { data, error } = await getClient().rpc('join_home', { invite_token: token });
  if (error) throw error;
  return data as Home;
}

export async function listFurniture(homeId: string): Promise<Furniture[]> {
  const { data, error } = await getClient().from('furniture')
    .select('id, home_id, name, source_url, width, height, depth, x, z, rotation')
    .eq('home_id', homeId).order('id');
  if (error) throw error;
  return (data as FurnitureRow[]).map(row => ({
    id: row.id, homeId: row.home_id, name: row.name, sourceUrl: row.source_url,
    width: row.width, height: row.height, depth: row.depth,
    x: row.x, z: row.z, rotation: row.rotation,
  }));
}

/** Insert or replace by UUID; callers can generate an ID with crypto.randomUUID(). */
export async function saveFurniture(item: Furniture): Promise<void> {
  const row: FurnitureRow = {
    id: item.id, home_id: item.homeId, name: item.name, source_url: item.sourceUrl,
    width: item.width, height: item.height, depth: item.depth,
    x: item.x, z: item.z, rotation: item.rotation,
  };
  const { error } = await getClient().from('furniture').upsert(row);
  if (error) throw error;
}

export async function deleteFurniture(homeId: string, id: string): Promise<void> {
  const { data, error } = await getClient().from('furniture').delete()
    .eq('home_id', homeId).eq('id', id).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Furniture not found or not accessible.');
}
