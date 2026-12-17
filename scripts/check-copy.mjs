import ts from 'typescript';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import drafts from '../src/i18n/drafts.json' with {type:'json'};

const sources=new Map(),rows=[],bindings={},feedback={};
// Check rendered call sites separately from the wider inventory. A matching
// constant, comment or server-side string cannot satisfy a JSX requirement.
function rendered(f,path,result=bindings,errors=feedback,translations=drafts){
 const used=[];
 function visit(n){
  if(ts.isJsxSelfClosingElement(n)&&n.tagName.getText(f)==='Feedback'){
   (errors[path]??=[]).push(n.attributes.getText(f));
  }
  if(ts.isStringLiteralLike(n)){
   const key=n.text.trim();
   let parent=n.parent;
   while(ts.isConditionalExpression(parent))parent=parent.parent;
   const call=ts.isCallExpression(parent)&&parent.expression.getText(f)==='tr';
   if(call&&ts.isJsxExpression(parent.parent)&&Object.hasOwn(drafts,key))used.push('tr '+key);
   if(ts.isJsxExpression(parent))parent=parent.parent;
   if(ts.isJsxAttribute(parent)){
    const attr=parent.name.getText(f),tag=parent.parent.parent.tagName.getText(f);
    if(tag==='Required'&&attr==='en'){
     assert.ok(Object.hasOwn(translations,key),'Missing required draft in '+path+' '+key);
     used.push('Required '+key);
    }
    if((tag==='Field'&&attr==='label'||tag==='Form'&&attr==='button')&&Object.hasOwn(drafts,key))used.push(tag+' '+key);
   }
  }
  ts.forEachChild(n,visit);
 }
 visit(f);
 if(used.length)result[path]=used.sort();
}
function file(path){
 const source=readFileSync(path,'utf8'),tags=new Map();
 function add(value,kind){
  const key=value.trim().replaceAll('&amp;','&').replaceAll('&apos;',"'");
  if(!/[a-z]/i.test(key)||key.length<2)return;
  if(!sources.has(key))sources.set(key,new Set());
  sources.get(key).add(path);
  tags.set(key,kind);
 }
 if(path.endsWith('.html')){
  for(const m of source.matchAll(/>([^<>]+)</g))if(!m[1].includes('{'))add(m[1],'visible');
 }else if(path.endsWith('.json')){
  for(const label of Object.values(JSON.parse(source)))add(label,'visible');
 }else if(path.endsWith('.sql')){
  for(const m of source.matchAll(/'(Booking [^'\n]+|Invoice [^'\n]+|Payment [^'\n]+|Venue [^'\n]+|Upcoming [^'\n]+|Refund [^'\n]+|[A-Z][a-z]+ [a-z]+[^'\n]*)'/g))add(m[1],'template');
 }else{
  const f=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
  if(path.endsWith('.tsx'))rendered(f,path);
  function visit(n){
   if(ts.isJsxText(n))add(n.text,'visible');
   if(ts.isStringLiteralLike(n)){
    const p=n.parent;
    const attr=ts.isJsxAttribute(p)?p:ts.isJsxExpression(p)&&ts.isJsxAttribute(p.parent)?p.parent:null;
    const name=attr?.name.getText(f),literal=n.text.trim();
    if(['placeholder','alt','aria-label','aria-description','title','label','button','en'].includes(name)){
     add(literal,['aria-label','aria-description','alt','label'].includes(name)?'accessible':'visible');
    }else if(!attr && !ts.isLiteralTypeNode(p) && !ts.isImportDeclaration(p) &&
      (/^[A-Z][a-z]|^[A-Za-z][^/]* [a-zA-Z]/.test(literal) || Object.hasOwn(drafts,literal)) &&
      !/^(?:select |insert |update |delete |with |GET|POST|Content-Type|Cache-Control|[a-z]+-[a-z]+ |[A-Za-z]+Error$)/.test(literal)){
     add(literal,path.endsWith('.tsx')?'expression':'server');
    }
   }
   ts.forEachChild(n,visit);
  }
  visit(f);
 }
 if(tags.size||path.endsWith('.tsx')){
  const kinds=['visible','accessible','expression','server','template'];
  const counts=kinds.map(k=>[...tags.values()].filter(x=>x===k).length);
  const translated=[...tags.keys()].filter(k=>Object.hasOwn(drafts,k)).length;
  rows.push('| ['+path+'](../'+path+') | '+[...counts,translated,tags.size-translated].join(' | ')+' |');
 }
}
const paths=readdirSync('src',{recursive:true}).map(p=>p.replaceAll('\\','/')).sort();
for(const path of paths)if((path.endsWith('.tsx')||path.endsWith('.ts'))&&!path.includes('vendor/')&&!path.endsWith('.test.ts'))file('src/'+path);
for(const path of ['20261217003700_notifications.sql','20261217003800_refund_review.sql'])file('supabase/migrations/'+path);
file('scripts/notification-worker.mjs');
file('public/offline.html');
file('src/data/sports.json');
const contract='scripts/required-copy.json';
if(process.argv.includes('--record-bindings'))writeFileSync(contract,JSON.stringify({bindings,feedback},null,2)+'\n');
const required=JSON.parse(readFileSync(contract,'utf8'));
function checkBindings(actual,expected){
 for(const [path,items] of Object.entries(expected)){
  const remaining=[...(actual[path]??[])];
  for(const item of items){
   const index=remaining.indexOf(item);
   assert.ok(index>=0,'Missing or bypassed language binding in '+path+' '+item);
   remaining.splice(index,1);
  }
 }
}
checkBindings(bindings,required.bindings);
checkBindings(feedback,required.feedback);
// Prove the guard against both a missing pair and a hard-coded bypass that
// leaves the English text in the file. These are in-memory negative fixtures.
for(const [path,key] of [
 ['src/app/account/access.tsx','Request another code'],
 ['src/app/account/workspace.tsx','Retry session check'],
 ['src/app/venue/[resource]/page.tsx','This venue is not currently available to view.']
]){
 const parse=s=>ts.createSourceFile(path,s,ts.ScriptTarget.Latest,true);
 const original=readFileSync(path,'utf8'),missing={...drafts};
 delete missing[key];
 assert.throws(()=>rendered(parse(original),path,{},{},missing),/Missing required draft/);
 const plain=original.replace(/<Required en=\{[^}]*\}\/>/g,tag=>tag.includes(key)?key:tag);
 const actual={};
 rendered(parse(plain),path,actual,{});
 assert.throws(()=>checkBindings(actual,{[path]:required.bindings[path]}),/Missing or bypassed/);
}
console.log('Rejected three missing pairs and three plain-text bypasses');
for(const key of ['Sign-in unsuccessful. Contact account support if access has changed.',
 'Code invalid or expired. Request a new code.','Confirmation could not be verified. Check your ticket or retry the same choice.',
 'Availability could not refresh. Check again before booking.','Booking cancelled.',
 'The request was not completed. Retry the same action.','Request unconfirmed. Retry the same action.']){
 assert.ok(Object.hasOwn(drafts,key)&&sources.has(key),'Missing critical error or confirmation '+key);
}
console.log(Object.values(required.bindings).flat().length+' required JSX uses and '+Object.values(required.feedback).flat().length+' feedback bindings checked');
const slots=s=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
const unused=[];
for(const [label,pair] of Object.entries(drafts)){
 if(!sources.has(label))unused.push(label);
 assert.equal(pair.length,2,label);
 for(const [i,value] of pair.entries()){
  assert.ok((i===0?/[\u0D80-\u0DFF]/:/[\u0B80-\u0BFF]/).test(value),label);
  assert.deepEqual(slots(value),slots(label),label);
  assert.ok(!/[{}<>]/.test(value.replace(/\{\w+\}/g,'')),label);
 }
}
assert.deepEqual(unused,[],'Unused draft labels: '+unused.join(', '));
const patterns=['{count} matching unit','{count} matching units','{minutes}m {seconds}s remaining'];
for(const key of patterns)assert.ok(drafts[key],key);
for(const key of sources.keys())if(slots(key).length&&Object.hasOwn(drafts,key))assert.ok(patterns.includes(key),key);
for(const key of ['unpaid','paid','partially paid','refunded','refund pending','Language','Booking calendar','Your booking ticket','Verify and hold slot','Sign out',
 'requires offline refund review. Bookey has not sent a refund.'])assert.ok(drafts[key],key);
const en=Object.fromEntries([...sources.keys()].sort().map(k=>[k,[...sources.get(k)]]));
const inventory=['# WO-09A · Source copy inventory','',
 'Generated by '+String.fromCharCode(96)+'node scripts/check-copy.mjs --write'+String.fromCharCode(96)+'. Each row counts distinct candidate literals per file. The [English index](../src/i18n/english.json) maps candidates to source files. [Draft pairs](../src/i18n/drafts.json) are Sinhala then Tamil. Neither has human sign-off.',
 '',
 'Static counts include expressions, labels, empty and loading states, validation, server errors and notification templates. These are review candidates, including some shared constants. A draft match measures vocabulary only. It does not establish runtime translation of every expression, generated document or delivery channel. User content stays in its original language. Unmatched copy uses English. See the [journey trace](LOCALIZATION.md) for browser coverage and gates.',
 '', '| Source | Visible | Accessible | Expression | Server | Template | Draft matches | English fallback |',
 '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',...rows,''].join('\n');
const json='{\n'+Object.keys(en).map(k=>'  '+JSON.stringify(k)+': '+JSON.stringify(en[k])).join(',\n')+'\n}\n';
for(const [path,content] of [['src/i18n/english.json',json],['docs/COPY_INVENTORY.md',inventory]]){
 if(process.argv.includes('--write'))writeFileSync(path,content);
 else assert.ok(readFileSync(path,'utf8')===content,path+' is stale. Check removed and missing copy.');
}
console.log(rows.length+' files, '+sources.size+' English candidates, '+Object.keys(drafts).length+' paired draft entries');
