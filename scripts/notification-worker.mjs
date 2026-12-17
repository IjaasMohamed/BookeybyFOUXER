// One tick on a caller-owned disposable PostgreSQL connection with bookey_notification_job.
export class MockTransport {
  effects=[];
  constructor(adapter,mode="accept"){
    if(!["MockKeyed","MockOnce"].includes(adapter))throw Error("Mock adapter required");
    this.adapter=adapter;this.mode=mode;
  }
  accept(payload){
    if(this.mode==="reject")return "failed";
    if(this.adapter==="MockOnce"||!this.effects.some(e=>e.key===payload.key))this.effects.push(payload);
    if(this.mode==="crash")throw Error("Mock lost acknowledgement");
    return "accepted";
  }
}
async function scalar(db,sql,args=[]){
  return (await db.query("select bookey_mail."+sql+" as value",args)).rows[0].value;
}
export const claim=db=>scalar(db,"claim()");
export async function processClaim(db,job,adapters){
  if(!job.key)return job.state;
  const params=[job.key,job.lease];
  if(!await scalar(db,"arm($1,$2)",params))return "expired";
  await db.query("begin");
  try{
    await db.query("set local statement_timeout='3s'");
    const request=await scalar(db,"dispatch($1,$2)",params);
    let state=request?.state??"expired";
    if(request?.payload){
      const transport=adapters[request.adapter];
      // Only synchronous, local mocks may execute inside this short authorization transaction.
      const result=transport instanceof MockTransport && transport.adapter===request.adapter
        ? transport.accept(request.payload) : "failed";
      state=await scalar(db,"finish($1,$2,$3)",[...params,result]);
    }
    await db.query("commit");
    return state;
  }catch(error){
    await db.query("rollback");
    throw error; // Durable arm survives a crash, fenced recovery owns the next decision.
  }
}
export async function tick(db,adapters={},limit=25){
  if(!Number.isInteger(limit)||limit<1||limit>25)throw Error("Invalid batch");
  const results=[];
  for(let n=0;n<limit;n++){
    const job=await claim(db);
    if(!job)break;
    results.push(await processClaim(db,job,adapters));
  }
  await scalar(db,"heartbeat()");
  return results;
}
