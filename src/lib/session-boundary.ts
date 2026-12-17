// Storage is per tab. Only an identity boundary can discard another session's credentials.
// Network loss and worker activation must leave pending operation keys untouched.
export function clearSession(area:"portal"|"customer"){
 const keys=area==="customer"?/^bookey-(account-|guest-claim|ticket-|hold-|rebook-|confirm-|operation-)/:
  /^bookey-(portal-|payment-|owner-operation-|new-subscription-plan:|subscription-request:|venue-fee:)/;
 for(const key of Object.keys(sessionStorage))if(keys.test(key))sessionStorage.removeItem(key);
}
