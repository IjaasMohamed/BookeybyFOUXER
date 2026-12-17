"use client";

import { useRef } from "react";
import type catalogue from "@/data/sports.json";
import { useFeedback } from "@/hooks/use-bookey-motion";

const activities = {
  futsal: "kick", snooker: "roll", "8-ball": "roll", "swimming-pool": "ripple",
  "ps5-gaming": "pixels", "gaming-pcs": "pixels", "indoor-games": "dice",
  "indoor-tennis": "bounce", "indoor-table-tennis": "bounce", "indoor-badminton": "shuttle",
} as const satisfies Record<keyof typeof catalogue, string>;

type Sport = keyof typeof activities;
function Subject({sport}: {sport: Sport}) {
  switch (sport) {
    case "futsal":
      return <><circle r="14"/><path d="M0 -6 6 -2 4 5H-4L-6 -2Z" fill="var(--on-accent)"/>
        <path d="M0 -6V-14M6 -2 13 -5M4 5 9 11M-4 5 -9 11M-6 -2 -13 -5" fill="none"/></>;
    case "snooker":
      return <><circle r="13"/><path d="M-8 -4Q-6 -9 -1 -9" stroke="#FBF6EC" strokeWidth="3" fill="none"/></>;
    case "8-ball":
      return <><circle r="14" fill="var(--on-accent)" stroke="var(--accent)"/><circle r="9"/>
        <g fill="none"><circle cy="-3" r="3"/><circle cy="3" r="3"/></g></>;
    case "swimming-pool":
      return <g fill="none" stroke="var(--accent)" strokeWidth="2.5">
        <ellipse rx="12" ry="4"/><ellipse rx="26" ry="10"/><ellipse rx="40" ry="16"/></g>;
    case "ps5-gaming":
    case "gaming-pcs":
      return <g stroke="none" className="pixel-light">
        <path d="M-14 -4H-6V4H-14ZM-6 -12H2V-4H-6ZM2 -4H10V4H2ZM10 -12H18V-4H10Z"/>
        <path d="M-6 4H2V12H-6ZM14 6H19V11H14Z" fill="var(--ink)"/></g>;
    case "indoor-badminton":
      return <g transform="rotate(55)"><path d="M-5 -3 -13 14Q0 20 13 14L5 -3ZM-4 -2 0 16 4 -2"/>
        <path d="M-6 -3V-7A6 6 0 0 1 6 -7V-3Z" fill="var(--ink)"/></g>;
    case "indoor-tennis":
      return <><circle r="13"/><path fill="none" d="M-9 -10Q3 0 -9 10M9 -10Q-3 0 9 10"/></>;
    case "indoor-table-tennis":
      return <circle r="8"/>;
    case "indoor-games":
      return <><rect x="-13" y="-13" width="26" height="26" rx="5"/>
        {[-6,0,6].map(n=><circle key={n} cx={n} cy={n} r="1.6" fill="var(--on-accent)"/>)}</>;
  }
}

export function SportScene({id}: {id?: string | null}) {
  const sport = id && Object.hasOwn(activities, id) ? id as Sport : "indoor-games";
  const ref = useRef<SVGGElement>(null);
  const effect = activities[sport];
  useFeedback(ref, effect, sport);
  return <svg className="sport-scene" viewBox="0 0 184 60" aria-hidden="true" data-sport={sport}>
    <g fill="none" stroke="var(--ink)" strokeLinecap="round" opacity=".48">
      {effect === "ripple" ? <path d="M11 27q8 -6 16 0t16 0t16 0M25 36q8 -6 16 0t16 0"/> :
       effect === "pixels" ? <path d="M18 31h19l7 -7h16m-30 15h15l6 -6h25M134 22h14l7 -7h16"/> :
       <path d="M18 47H166M30 28h30m-12 7h21m-8 -14h12"/>}
      {sport === "futsal" && <path d="M133 47V14h23l8 33M141 14v33m8 -33v33m-16 -24h24m-24 8h27m-27 8h29"/>}
      {sport === "indoor-table-tennis" && <path d="M16 42H168M78 42V26H63v16M34 42v11M150 42v11"/>}
    </g>
    <g transform="translate(107 30)" strokeWidth="1.6" stroke="var(--on-accent)" fill="var(--accent)">
      <g ref={ref} data-effect={effect}><Subject sport={sport}/></g>
    </g>
  </svg>;
}
