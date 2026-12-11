import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const directory='artifacts/venue-activation';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
let names=[];try{names=await readdir(directory);}catch(error){if(error.code!=='ENOENT')throw error;}
const images=names.filter(name=>/^(mobile|desktop)-(dark|light)-(owner-setup-needed|missing-fee|zero-fee|positive-fee|search-result|held-quote|issued-ticket|desk-check-in)\.jpg$/.test(name)).sort();
if(process.env.BOOKEY_ACTIVATION_OUTCOME==='success'&&images.length!==32)throw Error('Expected every activation screen at both widths in both themes');
let total=0;
for(const name of images){
 const bytes=await readFile(directory+'/'+name);total+=bytes.length;
 const metadata=JSON.parse(await readFile(directory+'/'+name.replace(/\.jpg$/,'.json'),'utf8'));
 if(bytes.length>220000)throw Error('Individual capture exceeds review budget');
 console.log('BOOKEY_ACTIVATION_CAPTURE '+JSON.stringify({file:name,revision,...metadata,sha256:createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')}));
}
if(total>1900000)throw Error('Activation captures leave insufficient room for their text index');
console.log('Venue activation screenshots: '+images.length+', '+total+' image bytes');
