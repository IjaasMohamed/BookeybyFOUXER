"use client";
import {Feedback,useWords,Required} from "@/i18n/provider";
import {useState,useRef,useEffect} from "react";
import {BrandLogo} from "@/components/brand";
import {account,type AccountState} from "@/lib/customer/client";
import {Field,Form} from "@/components/portal/forms";

const labels={login:"Sign in",signup:"Create account",verify:"Verify email",forgot:"Send recovery code",reset:"Reset password"} as const satisfies Record<string,import("@/i18n/messages").Draft>;
type Step=keyof typeof labels;
export function Access({initial,notice,complete}:{initial:"login"|"forgot";notice:string;complete:(s:AccountState)=>void}){
 const tr=useWords();
 const [step,change]=useState<Step>(initial),[email,setEmail]=useState(""),[message,setMessage]=useState(notice);
 const title=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{title.current?.focus();},[step]);
 const otp=step==="verify"||step==="reset";
 const label=step==="login"?"Password":"New password (12 or more characters)";
 return <section className="account-panel access"><BrandLogo/>
  <h1 ref={title} tabIndex={-1}>{tr(labels[step])}</h1>
  <p>{tr(otp?"If your address is eligible, check your inbox for a one-time code.":"Keep tickets and saved venues together. Guest booking is always available.")}</p>
  <Form key={step} button={labels[step]} fail={setMessage} submit={async fields=>{
   const result=await account<AccountState>(step,undefined,fields);
   setEmail(fields.email);
   if(step==="signup"||step==="forgot"){change(step==="signup"?"verify":"reset");return;}
   if(step==="reset"){
    change("login");setMessage("Password reset. Sign in again."+(result.providerPending?" Provider sign-out could not be confirmed.":""));return;
   }
   complete(result);
  }}>
   <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={email}/>
   {otp&&<label><Required en={"Account code"}/><input name="code" type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required/></label>}
   {step!=="forgot"&&step!=="verify"&&<Field name="password" label={label} type="password" autoComplete={step==="login"?"current-password":"new-password"}/>}
  </Form>
  <p role="status"><Feedback text={message}/></p>
  <div className="account-actions">{step==="login"?<>
   <button onClick={()=>{setMessage("");change("signup");}}><Required en={"Create account"}/></button>
   <button onClick={()=>{setMessage("");change("forgot");}}><Required en={"Forgot password?"}/></button></>:
   <button onClick={()=>{setMessage("");change("login");}}><Required en={"Back to sign in"}/></button>}
   {otp&&<button onClick={()=>change(step==="reset"?"forgot":"signup")}><Required en={"Request another code"}/></button>}</div>
 </section>;
}
