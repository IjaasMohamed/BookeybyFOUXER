export const id = (group, item) => String(group).padStart(8, '0') + '-0000-4000-8000-' + String(item).padStart(12, '0');
export const actors = {
  guest: 'guest', customer: id(9, 4), staff: id(9, 3), owner: id(9, 1),
  foreignOwner: id(9, 2), foreignStaff: id(9, 6), admin: id(9, 5),
};

const publicIds = [1, 2, 3, 4, 5];
const allVenues = [...publicIds, 6, 7, 8, 9];
const venueReads = {
  guest: publicIds, customer: publicIds, staff: [...publicIds, 6], owner: [...publicIds, 6],
  foreignOwner: [...publicIds, 9], foreignStaff: [...publicIds, 9], admin: allVenues,
};
const inventoryReads = { ...venueReads, owner: [...venueReads.owner, 10], admin: [...allVenues, 10] };
const managers = ['admin', 'owner'];
const bid = "'" + id(1, 1) + "'";
const vid = "'" + id(2, 6) + "'";
const rid = "'" + id(3, 6) + "'";
const staff = "'" + actors.staff + "'";
const key = (group, n) => "id='" + id(group, n) + "'";

// Reads list exact fixture keys. Each write targets business 1's private training court.
// Every operation runs in its own rolled-back transaction against the real API login.
export const matrix = {
  venue_addons: {
    read: venueReads, write: [], noDml: true,
    insert: `insert into public.venue_addons(business_id,venue_id,name,unit_minor,basis) values (${bid},${vid},'DEMO extra',100,'booking')`,
    update: "name='Changed'", target: key(14,6),
  },
  businesses: {
    deleteFixture: "insert into public.businesses(name) values ('Empty synthetic tenant') returning id",
    read: { guest:[1,2], customer:[1,2], staff:[1,2], owner:[1,2], foreignOwner:[1,2], foreignStaff:[1,2], admin:[1,2,3,4] },
    write: ['admin'], insert: "insert into public.businesses (name) values ('Test business')",
    update: "approval='suspended'", target: key(1, 1),
  },
  business_members: {
    readKey: 'user_id', read: { guest:null, customer:[], staff:[3], owner:[1,3], foreignOwner:[2,6], foreignStaff:[6], admin:[1,2,3,6] },
    write: [], noDml: true, insert: `insert into public.business_members values (${bid},'${actors.customer}','owner')`,
    update: "role='staff'", target: `business_id=${bid} and user_id=${staff}`,
  },
  staff_venues: {
    readKey: 'venue_id', read: { guest:null, customer:[], staff:[3,6], owner:[3,6], foreignOwner:[9], foreignStaff:[9], admin:[3,6,9] },
    write: [], noDml: true, insert: `insert into public.staff_venues (business_id,venue_id,user_id,can_schedule) values (${bid},'${id(2,1)}',${staff},true)`,
    update: 'can_schedule=false', target: `venue_id=${vid} and user_id=${staff}`,
  },
  platform_admins: {
    readKey: 'user_id', read: { guest:null, customer:[], staff:[], owner:[], foreignOwner:[], foreignStaff:[], admin:[5] },
    write: [], noDml: true, insert: `insert into public.platform_admins (user_id) values ('${actors.customer}')`,
    update: 'granted_at=now()', target: `user_id='${actors.admin}'`,
  },
  venues: {
    deleteFixture: `insert into public.venues(business_id,slug,name,city,kind) values (${bid},'empty-delete-fixture','Empty synthetic venue','Kandy','futsal') returning id`,
    read: venueReads, write: managers,
    insert: `insert into public.venues (business_id,slug,name,city,kind) values (${bid},'new-venue','Test court','Kandy','futsal')`,
    update: 'is_published=true', target: key(2, 6),
  },
  resources: {
    read: inventoryReads, write: managers,
    insert: `insert into public.resources (business_id,venue_id,name,kind) values (${bid},${vid},'Test court','court')`,
    update: "name='Updated'", target: key(3, 6),
  },
  opening_hours: {
    read: inventoryReads, write: [...managers, 'staff'],
    insert: `insert into public.opening_hours (business_id,venue_id,resource_id,iso_weekday,opens_at,closes_at) values (${bid},${vid},${rid},2,'10:00','12:00')`,
    update: "opens_at='09:00'", target: key(4, 6),
  },
  price_rules: {
    read: { ...inventoryReads, owner:[...inventoryReads.owner,11], admin:[...inventoryReads.admin,11] }, write: managers,
    insert: `insert into public.price_rules (business_id,venue_id,resource_id,hourly_minor,valid_from) values (${bid},${vid},${rid},10000,now())`,
    update: 'hourly_minor=90000', target: key(5, 6),
  },
};
