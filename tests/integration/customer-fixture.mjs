import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {withTestDatabase,migrateAndSeed} from '../db/fixture.mjs';
import {installClock} from '../db/booking-helpers.mjs';
import {productionServer} from './production-server.mjs';
import {withMockAuth} from './mock-auth.mjs';

export async function customerFixture(run,bindings={}){
 return withTestDatabase(async f=>{
  await migrateAndSeed(f.admin);await installClock(f.admin);
  await f.admin.query('grant bookey_gateway,bookey_portal to '+f.login);
  const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));
  try{
   await withMockAuth(f.admin,auth=>productionServer(f.apiConfig,'',url=>
    run({url,fixture:f,db:f.admin,mailbox,auth,mail:auth.server.mockCustomerMail}),
    {...auth.bindings,BOOKEY_CUSTOMER_AUTH:'mock',...bindings,BOOKEY_MOCK_MAILBOX:mailbox}));
  }finally{await rm(mailbox,{recursive:true,force:true});}
 });
}
