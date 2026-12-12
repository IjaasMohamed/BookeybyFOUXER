import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {jpegDimensions} from './jpeg-dimensions.mjs';

const directory='artifacts/venue-activation';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const filename=/^(mobile|desktop)-(dark|light)-(owner-setup-needed|missing-fee|zero-fee|positive-fee|search-result|held-quote|issued-ticket|desk-check-in)\.jpg$/;

let names=[];
try{names=await readdir(directory);}catch(error){if(error.code!=='ENOENT')throw error;}
const images=names.filter(name=>filename.test(name)).sort();
if(process.env.BOOKEY_ACTIVATION_OUTCOME==='success'&&images.length!==32)
 throw Error('Expected all eight activation screens at both widths in both themes');
let total=0;
for(const name of images){
 const bytes=await readFile(directory+'/'+name);
 const {viewport,theme,region}=JSON.parse(await readFile(directory+'/'+name.replace(/\.jpg$/,'.json'),'utf8'));
 const {width,height}=jpegDimensions(bytes);
 const [,layout,fileTheme]=filename.exec(name);
 const expected=layout==='mobile'?{width:360,height:800}:{width:1440,height:1000};
 if(viewport.width!==expected.width||viewport.height!==expected.height||theme!==fileTheme||!region)
  throw Error('Incorrect capture provenance for '+name);
 if(width<1||height<1||width>viewport.width||bytes.length>220000)throw Error('Invalid capture dimensions or size for '+name);
 total+=bytes.length;
 console.log('BOOKEY_ACTIVATION_METADATA '+JSON.stringify({file:name,revision,viewport,theme,region,width,height,bytes:bytes.length,
  sha256:createHash('sha256').update(bytes).digest('hex')}));
}
if(total>1900000)throw Error('Activation captures leave insufficient room for their text index');
console.log('Venue activation screenshots: '+images.length+', '+total+' image bytes');
