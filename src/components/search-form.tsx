"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import sports from "@/data/sports.json";
import { Button } from "./ui/primitives";

export function SearchForm({ destination = "", sport = "", demo = false }) {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  return <form className="sport-search" role="search" action="/search" method="get" onSubmit={() => setPending(true)}>
    {demo && <input type="hidden" name="source" value="demo" />}
    <label>Destination<input className="input" name="destination" placeholder="Any city"
      autoComplete="address-level2" maxLength={160} defaultValue={destination} /></label>
    <label>Sport<select className="input" name="sport" defaultValue={sport}>
      <option value="">All sports</option>
      {Object.entries(sports).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <Button type="submit"><Search size={17} aria-hidden="true" />Search units</Button>
    <span className="search-status" role="status">{pending && "Searching inventory…"}</span>
  </form>;
}
