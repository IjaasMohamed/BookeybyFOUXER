"use client";
import {Required,PaymentStatus} from "@/i18n/provider";
import {Form,Field,Choice,portal,type Values} from "./forms";
import {lkrInput} from "@/lib/pricing";
import {money,type Payment} from "@/lib/booking/client";
export function PaymentRecord({venue,booking,payment,demo,canCollect,canRefund,refresh,fail}:{venue:string;booking:string;payment:Payment;demo:boolean;canCollect:boolean;canRefund:boolean;refresh:()=>void;fail:(s:string)=>void}){
 async function save(kind:string,values:Values){
  const storage="bookey-payment-"+booking,payload=JSON.stringify({kind,...values});
  let previous:{payload:string;key:string}|null=null;try{previous=JSON.parse(sessionStorage.getItem(storage)??"null");}catch{}
  const operation=previous?.payload===payload?previous.key:crypto.randomUUID();
  sessionStorage.setItem(storage,JSON.stringify({payload,key:operation}));
  await portal("recordPayment",{venue,booking,operation,kind,...values});refresh();fail("Offline payment record saved. No money was moved by Bookey.");
 }
 return <section><h4><Required en={"Payment records"}/></h4>
  <p><Required en="Collected"/> {money(payment.collectedMinor)} · <Required en="Balance"/> {money(payment.balanceMinor)} · <PaymentStatus status={payment.status}/></p>
  {payment.refundDueMinor>0&&<p><Required en={"Offline refund pending:"}/> {money(payment.refundDueMinor)}<Required en={". Bookey has not sent a refund."}/></p>}
  <p>{demo?"DEMO · ":""}<Required en={"Record money already received or returned outside Bookey."}/></p>
  {!canCollect&&!canRefund&&payment.balanceMinor>0&&<p><Required en={"Pay-at-venue collection recording is currently disabled."}/></p>}
   {(canCollect||canRefund)&&<Form key={payment.balanceMinor+":"+payment.refundDueMinor+":"+canRefund} button={canRefund?"Record refund already returned":"Record payment received"} fail={fail}
    submit={f=>save(canRefund?"refund":"collection",f)}>
    <Field name="amount" label="Recorded amount (LKR)" type="number" min="0.01" step="0.01" defaultValue={lkrInput(payment.refundDueMinor||payment.balanceMinor)}/>
    <Choice name="method" label="Payment method" options={["cash","bank_transfer","other"]}/>
    <Field name="reference" label="Payment record reference" autoComplete="off"/>
   </Form>}
 </section>;
}
