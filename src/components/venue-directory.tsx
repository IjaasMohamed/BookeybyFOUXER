import { ChevronDown, Gamepad2, Volleyball, LayoutGrid, MapPin } from "lucide-react";
import { directory, kindNames, sampleRate, type Venue } from "@/lib/directory";
import { Card } from "@/components/ui/primitives";

function VenueCard({ venue }: { venue: Venue }) {
  const Icon = venue.kind === "futsal" ? Volleyball : Gamepad2;
  return <Card data-kind={venue.kind} className="venue-card">
    <summary>
      <span className="venue-symbol"><Icon size={25} aria-hidden="true" /></span>
      <span className="venue-name"><strong>{venue.name}</strong><span><MapPin size={12} aria-hidden="true" /> {venue.city}</span></span>
      <span className="kind-label">{kindNames[venue.kind]}</span>
      <ChevronDown className="chevron" size={18} aria-hidden="true" />
    </summary>
    <div className="venue-detail">
      <p><strong>{venue.resource}</strong> · {venue.format}</p>
      <p>Sample rate <strong>{sampleRate(venue.hourlyMinor)} / hour</strong></p>
    </div>
  </Card>;
}

const filters = [
  { id: "all", label: "All venues", icon: LayoutGrid },
  { id: "futsal", label: "Futsal", icon: Volleyball },
  { id: "gaming", label: "Gaming", icon: Gamepad2 },
] as const;

export function VenueDirectory() {
  return <section id="venues" className="directory" aria-labelledby="directory-title" tabIndex={-1}>
    <div className="directory-heading">
      <h2 id="directory-title">Venue directory</h2>
      <p className="demo-note">DEMO · Fictional venues <span aria-hidden="true">/</span> Sample rates</p>
    </div>
    <fieldset className="filters">
      <legend className="sr-only">Filter demo venues by activity</legend>
      {filters.map(({ id, label, icon: Icon }) => <label key={id}>
        <input type="radio" name="activity" id={"kind-" + id} defaultChecked={id === "all"} />
        <span><Icon size={16} aria-hidden="true" />{label}</span>
      </label>)}
    </fieldset>
    <div className="venue-list">{directory.map(venue => <VenueCard key={venue.slug} venue={venue} />)}</div>
  </section>;
}
