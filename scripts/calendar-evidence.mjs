import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
let names=[];try{names=await readdir('artifacts/calendar');}catch{}
const captures=names.filter(n=>/^(mobile|desktop)-(month|day|drawer|drawer-history)\.jpg$/.test(n)).sort();
for(const name of captures){
 const bytes=await readFile('artifacts/calendar/'+name);
 const metadata=JSON.parse(await readFile('artifacts/calendar/'+name.replace(/\.jpg$/,'.json'),'utf8'));
 if(bytes.length>350000)throw Error('Capture exceeds redacted review limit');
 console.log('BOOKEY_CALENDAR_CAPTURE '+JSON.stringify({file:name,revision,...metadata,sha256:createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')}));
}
console.log('Calendar capture files: '+captures.length);
