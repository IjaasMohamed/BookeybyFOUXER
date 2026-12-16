export const categories=["Staff","Equipment","Cleanliness","Value","Location"];
export const calculation="Each review averages five equally weighted scores. The overall rating averages approved visits and rounds to one decimal.";
export const tiers=["Bronze","Silver","Gold","Platinum","Diamond"];
export const replyRule="A venue owner or assigned manager can reply to an approved review. Their latest reply appears immediately. Hiding or editing the review removes the public reply.";
export function Scores({values}:{values:number[]}){
 return <dl className="score-list">{categories.map((label,i)=><div key={label}><dt>{label}</dt><dd>{values[i]} / 5</dd></div>)}</dl>;
}
