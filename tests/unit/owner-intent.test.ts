import {expect,it} from "vitest";
import {settleOwnerWrite,type OwnerIntent} from "@/lib/portal/owner-intent";
function memory(){
 const values=new Map<string,string>();
 return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};
}
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done;});return {promise,resolve};}
const original:OwnerIntent={key:"original-operation",fingerprint:"original-fields",retryable:false};
const next:OwnerIntent={key:"new-operation",fingerprint:"new-fields",retryable:false};
const success={ok:true,status:200},rejection={ok:false,status:409,error:"The booking quote changed."};
for(const outcome of [success,rejection])it("a deferred "+outcome.status+" response cannot overwrite the fresh operation after a fence",async()=>{
 const storage=memory();storage.setItem("request",JSON.stringify(original));
 const delayed=deferred<typeof success|typeof rejection>();
 const result=delayed.promise.then(response=>settleOwnerWrite(storage,"request",original,response));
 // A verified server fence cleared the old operation; the user began a fresh one.
 storage.removeItem("request");storage.setItem("request",JSON.stringify(next));
 delayed.resolve(outcome);expect(await result).toBe("superseded");expect(JSON.parse(storage.getItem("request")!)).toEqual(next);
});
it("a deferred rejection cannot resurrect an operation after its fence without a new request",async()=>{
 const storage=memory();storage.setItem("request",JSON.stringify(original));
 const delayed=deferred<typeof rejection>(),result=delayed.promise.then(response=>settleOwnerWrite(storage,"request",original,response));
 storage.removeItem("request");delayed.resolve(rejection);expect(await result).toBe("superseded");expect(storage.getItem("request")).toBeNull();
});
it("a stale rejection cannot replace newer fields under the same operation UUID",async()=>{
 const storage=memory();storage.setItem("request",JSON.stringify(original));
 const delayed=deferred<typeof rejection>(),result=delayed.promise.then(response=>settleOwnerWrite(storage,"request",original,response));
 const revised={...original,fingerprint:"reviewed-new-quote"};storage.setItem("request",JSON.stringify(revised));
 delayed.resolve(rejection);expect(await result).toBe("superseded");expect(JSON.parse(storage.getItem("request")!)).toEqual(revised);
});
it("current completion clears only its own operation and current quote errors retain the UUID",()=>{
 const storage=memory();storage.setItem("request",JSON.stringify(original));
 expect(settleOwnerWrite(storage,"request",original,rejection)).toBe("retained");
 expect(JSON.parse(storage.getItem("request")!)).toEqual({...original,retryable:true});
 expect(settleOwnerWrite(storage,"request",original,success)).toBe("completed");expect(storage.getItem("request")).toBeNull();
});
it("key reuse and stopped responses preserve recovery instead of permitting edited submission",()=>{
 const storage=memory();
 for(const error of ["This operation key belongs to different details.","This request was stopped. Start a new request."]){
  storage.setItem("request",JSON.stringify(original));
  expect(settleOwnerWrite(storage,"request",original,{ok:false,status:409,error})).toBe("retained");
  expect(JSON.parse(storage.getItem("request")!)).toEqual(original);
 }
});
