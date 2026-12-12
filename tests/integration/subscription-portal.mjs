import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fields} from '../db/portal-helpers.mjs';

export function invoicePortal(url) {
  async function call(body, cookie, origin = url) {
    const response = await fetch(url + '/api/portal', {method: 'POST', signal: AbortSignal.timeout(12000),
      headers: {'content-type':'application/json', origin, ...(cookie ? {cookie} : {})}, body: JSON.stringify(body)});
    return {status: response.status, headers: response.headers, data: await response.json()};
  }
  async function signIn(email, password) {
    const login = await call({action:'login', email, password});
    assert.equal(login.status, 200);
    return {state: login.data.state, cookie: login.headers.get('set-cookie').split(';')[0]};
  }
  async function register(adminCookie, label, fixtureEmail) {
    const business = randomUUID(), email = fixtureEmail ?? business + '@example.invalid';
    const issued = await call({action:'register', business, operation:randomUUID(),
      fields:{...fields, name:'DEMO ' + label, contact:'Fixture billing contact', email}}, adminCookie);
    assert.equal(issued.status, 200);
    const first = await signIn(email, issued.data.password);
    assert.equal(first.state, 'change');
    const password = randomUUID() + randomUUID();
    assert.equal((await call({action:'change', email, password:issued.data.password, next:password}, first.cookie)).status, 200);
    const ready = await signIn(email, password);
    assert.equal(ready.state, 'business');
    return {business, email, password, cookie: ready.cookie};
  }
  return {call, signIn, register};
}

export async function createInvoiceBookingFixture(call, owner, adminCookie, venueName = 'DEMO Invoice Courts') {
  const setup = async (kind, venue, resource, values) => {
    const response = await call({action:'setup',kind,business:owner.business,venue,resource,fields:values},owner.cookie);
    assert.equal(response.status,200,'authorized fixture '+kind);
    return response.data.id;
  };
  const venue = await setup('venue',null,null,{name:venueName,slug:'demo-invoice-'+owner.business,
    city:'Kandy',kind:'sports',rules:'Synthetic fixture',published:'on',approval:'off',slot:'30',min:'1',max:'4',buffer:'0'});
  const resource = await setup('resource',venue,null,{name:'DEMO Court',kind:'court',sportId:'indoor-tennis',capacity:'4',listed:'on'});
  await setup('hours',venue,resource,{day:'1',opens:'08:00',closes:'18:00'});
  await setup('price',venue,resource,{category:'base',hourly:'600.00',basis:'unit_hour',start:'2029-01-01',end:'',from:'00:00',until:'24:00',holiday:''});
  const fee=await call({action:'setVenueFee',business:owner.business,venue,operation:randomUUID(),amount:'0.00',expectedFeeMinor:null},adminCookie);
  assert.equal(fee.status,200);
  const selection={venue,resource,start:'2030-01-07T04:30:00Z',slots:1,players:1};
  const quote=await call({action:'ownerQuote',...selection},owner.cookie); assert.equal(quote.status,200);
  const created=await call({action:'ownerBooking',...selection,operation:randomUUID(),name:'DEMO Fixture Guest',phone:'070 000 0007',
    requests:'',channel:'phone',quoteRevision:quote.data.revision},owner.cookie);
  assert.equal(created.status,200); const booking=created.data.booking;
  const collected=await call({action:'recordPayment',venue,booking,operation:randomUUID(),kind:'collection',
    amount:'100.00',method:'cash',reference:'DEMO existing offline receipt'},owner.cookie);
  assert.equal(collected.status,200);
  return {booking,venue,resource};
}
