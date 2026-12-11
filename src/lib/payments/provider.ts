import {createHash} from "node:crypto";
export type PaymentRequest={booking:string;operation:string;amountMinor:number;currency:"LKR"};
export type PaymentResult={provider:"mock";reference:string;state:"not_processed";collectedMinor:0};
export interface PaymentProvider {
  collect(request:PaymentRequest):Promise<PaymentResult>;
  refund(request:PaymentRequest):Promise<PaymentResult>;
}
// Contract-only adapter. It neither collects funds nor claims a payment/refund happened.
export class MockPaymentProvider implements PaymentProvider {
  private result(action:string,request:PaymentRequest):PaymentResult {
    if(!Number.isSafeInteger(request.amountMinor)||request.amountMinor<0||request.currency!=="LKR")
      throw new Error("Invalid payment request");
    return {provider:"mock",reference:createHash("sha256").update(JSON.stringify([action,request.booking,request.operation,request.amountMinor,request.currency])).digest("hex"),
      state:"not_processed",collectedMinor:0};
  }
  async collect(request:PaymentRequest){return this.result("collect",request);}
  async refund(request:PaymentRequest){return this.result("refund",request);}
}
