import {readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import pg from 'pg';

const directory=new URL('../supabase/migrations/',import.meta.url);
export async function versions(){
  return (await readdir(directory)).filter(f=>/^\d{14}_.+\.sql$/.test(f)).sort().map(f=>f.slice(0,14));
}
// All statements in this inspection run in one read-only transaction. Only counts and version IDs leave it.
export async function inspect(db,expected){
  await db.query('begin isolation level repeatable read read only');
  try{
    const {rows:[state]}=await db.query(`select
      (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname in ('bookey_ops','bookey_private','bookey_catalog') and c.relkind in ('r','p')
        or n.nspname='public' and c.relkind in ('r','p') and c.relname in
        ('platform_admins','businesses','business_members','venues','resources','price_rules','opening_hours','staff_venues')) tables,
      to_regclass('supabase_migrations.schema_migrations') is not null history,
      to_regclass('auth.users') is not null auth,
      to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null broadcast,
      exists(select from pg_available_extensions where name='pg_cron') cron_available,
      to_regclass('cron.job') is not null cron_installed,
      to_regclass('storage.objects') is not null storage`);
    const applied=state.history?(await db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r=>r.version):[];
    const aligned=applied.length<=expected.length&&applied.every((v,i)=>v===expected[i]);
    const layoutOk=(state.tables===0)===(applied.length===0);
    const job=state.cron_installed?(await db.query("select count(*)::int as n from cron.job where jobname='bookey-expire-holds' and active and schedule='* * * * *' and command='select bookey_private.booking_maintenance()'")).rows[0].n:0;
    return {bookeyTables:state.tables,migrationHistory:state.history,repositoryVersions:expected,recordedVersions:applied,
      aligned:aligned&&layoutOk,auth:state.auth,broadcast:state.broadcast,cronAvailable:state.cron_available,expiryJobs:job,storage:state.storage};
  }finally{await db.query('rollback');}
}
export function stagingClient(connection,application){
  const url=new URL(connection);
  for(const key of ['ssl','sslmode','sslcert','sslkey','sslrootcert','uselibpqcompat'])url.searchParams.delete(key);
  return new pg.Client({connectionString:url.href,application_name:application,connectionTimeoutMillis:5000,
    statement_timeout:8000,ssl:{rejectUnauthorized:true}});
}
async function main(){
  const expected=await versions();
  const url=process.env.STAGING_DATABASE_URL;
  if(!url){console.log('Hosted database inspection NOT RUN · missing STAGING_DATABASE_URL');return 2;}
  let db;
  try{db=stagingClient(url,'bookey-readonly-preflight');await db.connect();const result=await inspect(db,expected);console.log(JSON.stringify(result));return result.aligned?0:1;}
  catch{console.log('Hosted database inspection NOT RUN · connection or read-only inspection unavailable');return 2;}
  finally{await db?.end().catch(()=>{});}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.exitCode=await main();
