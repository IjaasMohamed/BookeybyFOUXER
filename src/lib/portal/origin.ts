export function portalOrigin(request:Request) {
  const host=request.headers.get("host")??"";
  const loopback=/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return process.env.BOOKEY_PORTAL_ORIGIN??((loopback?"http://":"https://")+host);
}
export function sameOrigin(request:Request){return request.headers.get("origin")===portalOrigin(request);}
