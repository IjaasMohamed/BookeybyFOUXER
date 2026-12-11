import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
let names=[];try{names=await readdir('artifacts/owner-operations');}catch{}
const captures=names.filter(n=>/^(mobile|desktop)-(dark|light)-(booking-form|booking-quote|booking-details|closure-preview|closure-confirm|public-closed|hold-ended|request-recovery)\.jpg$/.test(n)).sort();
for(const name of captures){
 const bytes=await readFile('artifacts/owner-operations/'+name);
 const metadata=JSON.parse(await readFile('artifacts/owner-operations/'+name.replace(/\.jpg$/,'.json'),'utf8'));
 if(bytes.length>350000)throw Error('Capture exceeds redacted review limit');
 console.log('BOOKEY_OWNER_CAPTURE '+JSON.stringify({file:name,revision,...metadata,sha256:createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')}));
}
console.log('Owner operation capture files: '+captures.length);
