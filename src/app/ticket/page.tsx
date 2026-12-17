import {Required} from "@/i18n/provider";
import {ManageBooking} from "../manage/manage-booking";
export default function Page(){return <main id="main" tabIndex={-1} className="frame information"><h1><Required en={"Booking confirmation"}/></h1><ManageBooking ticketOnly/></main>;}
