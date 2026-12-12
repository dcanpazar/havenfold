import {readFile,writeFile} from 'node:fs/promises';
import ts from 'typescript';

const compile=source=>ts.transpile(source,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022});
const url=code=>`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const geometry=compile(await readFile(new URL('../src/planGeometry.ts',import.meta.url),'utf8'));
const architecture=compile(await readFile(new URL('../src/architecture.ts',import.meta.url),'utf8'))
  .replace("'./planGeometry'",JSON.stringify(url(geometry)));
const {apartmentPlan}=await import(url(architecture));
const snapshot=JSON.stringify(apartmentPlan);
if(snapshot.includes('$home_plan$'))throw new Error('Apartment snapshot contains the SQL delimiter.');
const sql=`-- Replace YOUR_USER_ID with the User UID shown in Supabase Authentication > Users.
-- Run migrations through 20261211000002_account_plans.sql before running this script.
-- Do not run this script for another account.
do $import$
declare target uuid := 'YOUR_USER_ID'::uuid;
begin
  if not exists (select 1 from auth.users where id = target) then
    raise exception 'User ID not found';
  end if;
  insert into public.pending_plan_imports(owner_id, name, plan)
  values (target, 'Maikammer', $home_plan$${snapshot}$home_plan$::jsonb);
end;
$import$;
`;
await writeFile(new URL('../supabase/my-apartment-import.sql',import.meta.url),sql,{encoding:'utf8',flag:'wx'});
console.log('Prepared supabase\\my-apartment-import.sql. Replace YOUR_USER_ID before running it.');
