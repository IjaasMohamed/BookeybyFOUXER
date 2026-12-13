// Disposable Realtime container only. Input stays on stdin, output contains counts and status only.
import {createInterface} from 'node:readline';
const sockets=new Map(),labels=new Map(),counts={};
let counter=0;
function emit(value){console.log(JSON.stringify(value));}
async function join({who,jwt,topic,label,key}){
 let entry=sockets.get(who);
 if(!entry){
  const ws=new WebSocket('ws://realtime-dev:4000/socket/websocket?apikey='+key+'&vsn=1.0.0');
  const send=(topic,event,payload)=>ws.send(JSON.stringify({topic,event,payload,ref:String(++counter)}));
  const pending=new Map();
  ws.addEventListener('error',()=>emit({error:'socket error'}));
  ws.addEventListener('close',e=>emit({error:'socket closed',code:e.code}));
  ws.addEventListener('message',e=>{
   const d=JSON.parse(e.data);
   if(d.event==='phx_reply'&&pending.has(d.topic)){
    pending.get(d.topic)(d.payload.status);pending.delete(d.topic);
   }else if(d.event==='broadcast'&&d.payload.event==='occupancy'){
    const key=labels.get(who+d.topic);
    if(!key||!d.payload.payload.resource||Object.keys(d.payload.payload).some(k=>!['resource','id'].includes(k)))emit({error:'unexpected payload'});
    counts[key]++;
   }else if(d.event==='phx_error'||d.event==='phx_close')emit({error:d.event});
  });
  await new Promise(r=>ws.onopen=r);
  setInterval(()=>send('phoenix','heartbeat',{}),15000).unref();
  entry={ws,send,pending,jwt};sockets.set(who,entry);
 }
 const name='realtime:'+topic;
 labels.set(who+name,label);counts[label]=0;
 return new Promise(resolve=>{
  entry.pending.set(name,resolve);
  entry.send(name,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{key:'',enabled:false},postgres_changes:[],private:true},access_token:entry.jwt});
 });
}
for await(const line of createInterface({input:process.stdin})){
 const req=JSON.parse(line);
 if(req.who)emit({join:await join(req)});
 else emit({connected:[...sockets.values()].every(e=>e.ws.readyState===1),counts});
}
process.exit(0);
