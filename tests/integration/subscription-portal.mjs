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
  async function register(adminCookie, label) {
    const business = randomUUID(), email = business + '@example.invalid';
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
