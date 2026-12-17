"use client";
import {useWords,Required} from "@/i18n/provider";
import { useEffect, useState } from "react";
import {Filters,PlayTime} from "./find-controls";
import {query} from "@/lib/find";
import { Search } from "lucide-react";
import sports from "@/data/sports.json";
import { Button } from "./ui/primitives";

export function SearchForm({ destination = "", sport = "", demo = false, home=false, criteria=query.parse({}), venue="" }) {
  const tr=useWords();
 const [pending, setPending] = useState(false);
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  return <form className="sport-search" role="search" action={venue?"/venue/"+venue+"#games":"/search"} method="get" onSubmit={() => setPending(true)}>
    {demo && <input type="hidden" name="source" value="demo" />}
    {venue?<><input type="hidden" name="sport" value={sport}/><input type="hidden" name="destination" value={destination}/></>:<><label><Required en={"Destination"}/><input className="input" name="destination" placeholder={tr("Any city")}
      autoComplete="address-level2" maxLength={160} defaultValue={destination} /></label>
    <label><Required en={"Sport"}/><select className="input" name="sport" defaultValue={sport}>
      <option value="">{tr("All sports")}</option>
      {Object.entries(sports).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label></>}

    {home&&<PlayTime c={criteria}/>}
    <Button type="submit"><Search size={17} aria-hidden="true" />{venue?tr("Update times"):<Required en={"Search units"}/>}</Button>
    {!demo&&!home&&<Filters c={criteria}/>}
    <span className="search-status" role="status">{pending && tr("Searching inventory…")}</span>
  </form>;
}
