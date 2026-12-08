import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {withTestDatabase,migrateAndSeed} from '../tests/db/fixture.mjs';
import {productionServer} from '../tests/integration/production-server.mjs';

// The fixture refuses non-loopback database addresses and creates a separate database.
await withTestDatabase(async f=>{
  await migrateAndSeed(f.admin,{through:'20261208001400'});
  await migrateAndSeed(f.admin,{seedDemo:false});
  await f.admin.query('grant bookey_gateway to '+f.login);
  const mailbox=await mkdtemp(join(tmpdir(),'bookey-mail-'));
  try {
    await productionServer(f.apiConfig,'',async url=>{
      console.log('Guest preview:',url+'/search?destination=Colombo&sport=futsal');
      console.log('Select a future Monday. Use a .invalid email. Private mailbox directory:',mailbox);
      await new Promise(resolve=>{
        const stop=()=>{process.off('SIGINT',stop);process.off('SIGTERM',stop);resolve();};
        process.once('SIGINT',stop);process.once('SIGTERM',stop);
      });
    },{BOOKEY_MOCK_MAILBOX:mailbox});
  } finally {await rm(mailbox,{recursive:true,force:true});}
});
