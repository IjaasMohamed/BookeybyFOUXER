import {connection} from "next/server";
import {CustomerAccount} from "./workspace";
import "./account.css";

export const metadata={title:"My account",robots:{index:false,follow:false}};
export default async function AccountPage(){
 await connection();
 return <main className="frame account" id="main" tabIndex={-1}><CustomerAccount/></main>;
}
