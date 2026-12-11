import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
let names=[];try{names=await readdir('artifacts/configuration');}catch{}
const captures=names.filter(n=>/^(mobile|desktop)-(dark|light)-(booking-rules|profile|resource|hours|pricing|addons|deposit|gallery|public-profile|owner-quote|saved-booking|guest-choices|guest-hold|guest-ticket|move-refund)\.jpg$/.test(n)).sort();
let total=0;
for(const name of captures){
 const bytes=await readFile('artifacts/configuration/'+name);total+=bytes.length;
 const metadata=JSON.parse(await readFile('artifacts/configuration/'+name.replace(/\.jpg$/,'.json'),'utf8'));
 if(bytes.length>250000)throw Error('Capture exceeds redacted review limit');
 console.log('BOOKEY_CONFIGURATION_CAPTURE '+JSON.stringify({file:name,revision,...metadata,sha256:createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')}));
}
if(total>1900000)throw Error('Configuration captures leave no room for the text evidence index');
console.log('Configuration captures: '+captures.length+'; image bytes: '+total);
