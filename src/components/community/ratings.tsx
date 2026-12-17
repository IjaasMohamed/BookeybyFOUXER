import {Copy,Required} from "@/i18n/provider";
import {publicInsight,type SportFacts} from "@/lib/analytics/insights";
import {bookingQuery} from "@/lib/booking/gateway";
import {Scores,calculation} from "./scores";

export type Summary={count:number;overall:number;scores:number[];items:{
 alias:string;body:string;reply:string|null;demo:boolean;scores:number[]}[]};
export async function PublicReviews({unit,data}:{unit:string;data?:Summary}){
 let insight="Sport summary unavailable. Reload to try again.";
 try{insight=publicInsight(await bookingQuery<SportFacts|null>("sportInsight",[unit]));}catch{}
 return <><section className="community" aria-label="Sport insight"><h2>Sport insight</h2><p>{insight}</p></section>
 <section className="community" aria-label="Visitor reviews"><h2><Required en={"Verified reviews"}/></h2>
  {!data?<p role="status"><Copy en={"Reviews are temporarily unavailable. Reload to try again."}/></p>:
   !data.count?<p><Required en={"No approved reviews yet."}/></p>:<>
    <p className="league-score">{data.overall.toFixed(1)} / 5</p>
    <p>{data.count} approved {data.count===1?"review":"reviews"} · {calculation}</p>
    <Scores values={data.scores}/>
    <h3>Recent reviews</h3>
    {data.items.map((item,i)=><article key={i}>
     <strong>{item.demo?"DEMO · ":""}{item.alias}</strong>
     <p>{item.body}</p><Scores values={item.scores}/>
     {item.reply&&<blockquote><strong>Venue reply</strong><p>{item.reply}</p></blockquote>}
    </article>)}
   </>}
 </section></>;
}
