export const MAX_RATE_MINOR=2_147_483_647;
export const MAX_QUOTE_MINOR=Number.MAX_SAFE_INTEGER;

export function parseLkrMinor(input:unknown,options:{allowZero?:boolean;maxMinor?:number}={}):number{
 const max=options.maxMinor??MAX_RATE_MINOR;
 if(!Number.isSafeInteger(max)||max<0)throw new Error("Invalid money bound");
 if(typeof input!=="string"||!/^\d{1,12}(?:\.\d{1,2})?$/.test(input.trim()))
  throw new Error("Enter an LKR amount with at most two decimal places.");
 const [whole,fraction=""]=input.trim().split(".");
 const minor=BigInt(whole)*100n+BigInt(fraction.padEnd(2,"0"));
 if(minor<(options.allowZero?0n:1n)||minor>BigInt(max))
  throw new Error("The LKR amount is outside the permitted range.");
 return Number(minor);
}

function integerMinor(value:number|string|bigint):bigint{
 if(typeof value==="number"&&!Number.isSafeInteger(value))throw new Error("Invalid minor-unit amount");
 if(typeof value==="string"&&!/^-?\d+$/.test(value))throw new Error("Invalid minor-unit amount");
 return BigInt(value);
}

export function lkrInput(value:number|string|bigint):string{
 const minor=integerMinor(value);
 if(minor<0n)throw new Error("Use a nonnegative LKR amount.");
 return (minor/100n).toString()+"."+(minor%100n).toString().padStart(2,"0");
}

export function formatLkrMinor(value:number|string|bigint):string{
 const minor=integerMinor(value),absolute=minor<0n?-minor:minor;
 const whole=new Intl.NumberFormat("en-LK",{maximumFractionDigits:0}).format(absolute/100n);
 return (minor<0n?"−":"")+"LKR\u00a0"+whole+"."+(absolute%100n).toString().padStart(2,"0");
}
