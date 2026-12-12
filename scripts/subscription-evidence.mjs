import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {jpegDimensions} from './jpeg-dimensions.mjs';

const settlement=process.argv.includes('--settlement');
const directory=settlement?'artifacts/subscription-settlement':'artifacts/subscription-invoices';
const label=settlement?'Settlement':'Invoice';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const complete=process.env.BOOKEY_INVOICE_OUTCOME==='success';
const screens=settlement
  ? ['entry','partial','paid','reversed','statement','print','grace','suspended','reinstated']
  : ['plan','partial-month','assignment','draft','issued','statement','owner-invoice','print'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const load=async file=>readFile(join(directory,file));
const json=async file=>JSON.parse(await load(file));
let files=[];
try {files=await readdir(directory);} catch(error) {if(error.code!=='ENOENT')throw error;}
let images=0,pdfs=0,bytes=0;
for(const [layout,width,height] of [['mobile',360,800],['desktop',1440,1000]]) {
  for(const theme of ['dark','light']) {
    const prefix=layout+'-'+theme+'-';
    const records=[];
    function record(kind,metadata) {
      records.push(metadata);
      console.log(kind+' '+JSON.stringify(metadata));
    }
    function check(meta) {
      if(meta.viewport?.width!==width||meta.viewport?.height!==height||meta.theme!==theme||!meta.region) throw Error('Invalid invoice capture provenance for '+prefix);
    }
    for(const screen of screens) {
      const name=prefix+screen+'.jpg';
      if(!files.includes(name)) {if(complete)throw Error('Missing '+name);continue;}
      const data=await load(name),meta=await json(prefix+screen+'.json'),shape=jpegDimensions(data);
      check(meta);
      if(shape.width<150||shape.width>width||shape.height<100||data.length>220000)throw Error('Invalid invoice image size for '+name);
      bytes+=data.length;images++;
      record('BOOKEY_INVOICE_METADATA',{file:name,revision,viewport:{width,height},theme,region:meta.region,
        width:shape.width,height:shape.height,bytes:data.length,sha256:hash(data)});
    }
    const name=prefix+'print-review.pdf';
    if(!files.includes(name)) {if(complete)throw Error('Missing redacted PDF '+name);continue;}
    const data=await load(name),meta=await json(prefix+'pdf.json');check(meta);
    if(data.length>220000||data.subarray(0,5).toString()!=='%PDF-'||meta.redactedBytes!==data.length||meta.redactedSha256!==hash(data)||
       !Number.isInteger(meta.originalBytes)||meta.originalBytes<100||!/^[a-f0-9]{64}$/.test(meta.originalSha256))throw Error('Invalid invoice PDF proof for '+name);
    bytes+=data.length;pdfs++;
    record('BOOKEY_INVOICE_PDF_METADATA',{file:name,revision,viewport:{width,height},theme,region:meta.region,
      bytes:data.length,sha256:hash(data),originalBytes:meta.originalBytes,originalSha256:meta.originalSha256});
    // Expose the fingerprints to reviewers through the Checks API as well as the job log.
    if(complete && process.env.GITHUB_ACTIONS==='true') {
      console.log('::notice title='+label+' evidence '+layout+' '+theme+'::'+JSON.stringify(records).replaceAll('%','%25'));
    }
  }
}
if(complete&&(images!==4*screens.length||pdfs!==4))throw Error('Expected all subscription screenshots and four redacted PDF review copies');
if(bytes>1900000)throw Error('Insufficient room for the sprint text index');
console.log('Subscription evidence: '+images+' screenshots, '+pdfs+' redacted PDFs, '+bytes+' total archive bytes');
