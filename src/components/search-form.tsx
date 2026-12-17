"use client";
import {useWords,Required} from "@/i18n/provider";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import sports from "@/data/sports.json";
import { Button } from "./ui/primitives";

export function SearchForm({ destination = "", sport = "", demo = false }) {
  const tr=useWords();
 const [pending, setPending] = useState(false);
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  return <form className="sport-search" role="search" action="/search" method="get" onSubmit={() => setPending(true)}>
    {demo && <input type="hidden" name="source" value="demo" />}
    <label><Required en={"Destination"}/><input className="input" name="destination" placeholder={tr("Any city")}
      autoComplete="address-level2" maxLength={160} defaultValue={destination} /></label>
    <label><Required en={"Sport"}/><select className="input" name="sport" defaultValue={sport}>
      <option value="">{tr("All sports")}</option>
      {Object.entries(sports).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <Button type="submit"><Search size={17} aria-hidden="true" /><Required en={"Search units"}/></Button>
    <span className="search-status" role="status">{pending && tr("Searching inventory…")}</span>
  </form>;
}
