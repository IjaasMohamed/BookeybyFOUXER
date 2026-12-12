import {randomUUID} from 'node:crypto';
import {company} from '../../src/config/company.ts';
import {actors} from './policy-matrix.mjs';
import {fields, portalAs, result} from './portal-helpers.mjs';

export const issuer = {name: company.name, phone: company.phone, email: company.email, website: company.website};
export const billingSql = {
  plan: 'select bookey_ops.save_subscription_plan($1,$2,$3,$4,$5,$6,$7,$8) as value',
  assignmentReview: 'select bookey_ops.review_subscription_assignment($1,$2,$3,$4) as value',
  assign: 'select bookey_ops.assign_subscription($1,$2,$3,$4,$5,$6) as value',
  draft: 'select bookey_ops.review_subscription_invoice($1,$2) as value',
  issue: 'select bookey_ops.issue_subscription_invoice($1,$2,$3,$4,$5) as value',
  invoice: 'select bookey_ops.subscription_invoice($1) as value',
  statement: 'select bookey_ops.subscription_statement($1) as value',
  settle:'select bookey_ops.settle_subscription($1,$2,$3,$4,$5,$6,$7,$8,$9) as value',
  policy:'select bookey_ops.set_subscription_policy($1,$2,$3,$4,$5) as value',
  policyState:'select bookey_ops.subscription_policy_state($1) as value',
  catalog: 'select bookey_ops.subscription_catalog() as value'
};

export const billingCall = (f, method, values = [], actor = {id: actors.admin}) =>
  portalAs(f, actor.id, db => result(db, billingSql[method], values), actor.epoch);

export async function registeredBillingOwner(f, label) {
  const business = randomUUID(), operation = randomUUID();
  await portalAs(f, actors.admin, db => db.query('select bookey_ops.reserve_account($1,$2,$3)', [
    business, {...fields, name: 'DEMO ' + label, email: business + '@example.invalid'}, operation
  ]));
  const account = (await f.admin.query('select user_id,epoch from bookey_ops.accounts where business_id=$1', [business])).rows[0];
  // Only the Auth provider is simulated. Registration, owner issue and first change use their actual RPCs.
  await f.admin.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)', [account.user_id, {bookey_epoch: account.epoch}]);
  await portalAs(f, actors.admin, db => db.query('select bookey_ops.finish_issue($1,$2)', [business, operation]));
  const epoch = randomUUID();
  await portalAs(f, account.user_id, db => db.query('select bookey_ops.finish_change($1)', [epoch]), account.epoch);
  return {business, id: account.user_id, epoch};
}
