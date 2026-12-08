import {randomUUID} from 'node:crypto';
export const fields = {name:'Test club',kind:'gaming',district:'Kandy',city:'Kandy',contact:'Demo owner',
  phone:'+94000000000',email:'owner@example.invalid',commission:2,billing:'Synthetic monthly terms',demo:true};
export async function portalAs(fixture,uid,work,epoch=null) {
  const db=await fixture.connect();
  try {
    await db.query('begin');
    await db.query('set local role bookey_portal');
    await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
      [uid,JSON.stringify({sub:uid,app_metadata:{bookey_epoch:epoch}})]);
    const result=await work(db);await db.query('commit');return result;
  } finally {await db.end();}
}
export const result=async(db,sql,params=[])=>(await db.query(sql,params)).rows[0]?.value;
export async function reserve(f,admin) {
  const bid=randomUUID(),op=randomUUID();
  await portalAs(f,admin,db=>db.query('select bookey_ops.reserve_account($1,$2,$3)',[bid,fields,op]));
  return {bid,op};
}
