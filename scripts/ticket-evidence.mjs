import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
let names=[];try{names=await readdir('artifacts/tickets');}catch{}
for(const name of names.filter(n=>/^(mobile|desktop)-(ticket|manage|owner-payment|cancelled)\.jpg$/.test(n)).sort()){
 const bytes=await readFile('artifacts/tickets/'+name);
 if(bytes.length>150000)throw Error('Capture exceeds redacted review limit');
 console.log('BOOKEY_CAPTURE '+JSON.stringify({file:name,revision,sha256:createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')}));
}
console.log('Ticket capture files: '+names.length);
