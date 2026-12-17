import { createHash, randomUUID } from 'node:crypto';
import { id } from './policy-matrix.mjs';

export const digest = value => createHash('sha256').update(value).digest('hex');
export const monday = '2030-01-07T04:30:00Z'; // 10:00 in Colombo
export const baseline = '2030-01-01T00:00:00Z';
export function holdArgs(overrides = {}) {
  const key = randomUUID();
  return { key, token:digest(key), phone:digest('phone'+key), ip:digest('ip'+key), customer:null,
    resource:id(3,1), start:monday, slots:2, ...overrides };
}
export async function hold(db, a) {
  const q = await db.query('select bookey_private.create_hold($1,$2,$3,$4,$5,$6,$7,$8) as result',
    [a.key,a.token,a.phone,a.ip,a.customer,a.resource,a.start,a.slots]);
  return q.rows[0].result;
}
export async function manage(db, booking, a, action, key=randomUUID(), move={}) {
  const q = await db.query('select bookey_private.manage_booking($1,$2,$3,$4,$5,$6,$7) as result',
    [booking.id,a.token,key,action,move.resource??null,move.start??null,move.slots??null]);
  return q.rows[0].result;
}
export async function installClock(admin) {
  await admin.query(`create table bookey_test_meta.clock (at timestamptz not null);
    create or replace function bookey_private.booking_now() returns timestamptz language sql volatile security definer
    set search_path='' as $$ select at from bookey_test_meta.clock $$`);
  await admin.query('insert into bookey_test_meta.clock values($1)',[baseline]);
}
export async function resetBookings(admin) {
  const extras=(await admin.query("select to_regnamespace('bookey_extra') is not null enabled")).rows[0].enabled
    ? 'bookey_extra.allocations,bookey_extra.items,bookey_extra.receipts,' : '';
  await admin.query('truncate '+extras+'bookey_private.booking_details,bookey_private.owner_requests,bookey_private.closure_events,bookey_private.closure_groups,bookey_private.reservation_history,bookey_private.payment_entries,bookey_ops.disputes,bookey_private.booking_operations,bookey_private.reservations');
  await admin.query('update bookey_test_meta.clock set at=$1',[baseline]);
}
