# Assumptions

| ID | Assumption | Why | How to change |
| --- | --- | --- | --- |
| A-001 | Keep the complete square canvas of the supplied horizontal SVG lockup. | The Owner prohibits cropping or stretching. | Supply a tightly framed, approved export. |
| A-002 (resolved) | The footer uses the original FOUXER JPEG. | The Owner supplied the three missing originals in `4180663`. | An approved replacement needs a new production browser check and refreshed captures. |
| A-003 | Deliver foundation contact, About and error surfaces now. Apply the same contacts to later product screens as their work orders open. | S-01 excludes login, booking and payments. | Tech Lead schedules the mapped stories. |
| A-004 | A resource uses 30-minute slots with up to eight consecutive slots unless configured otherwise. Holds stop at the slot start. | S-02 needs a server-derived bookable range. | Set the venue slot configuration and update the boundary tests. |
| A-005 | Synthetic terms use the proposed 5,000-minor-unit fee and 720-minute change window. A real venue needs an explicit fee. | The Owner’s commercial terms await approval. | The trusted operator sets the fee and venue policy after approval. |
| A-006 | Use 30 attempts per IP and six per phone per minute, plus at most five and two active holds respectively. Unsigned ingress shares one IP budget. | The directive requires caps and leaves the thresholds open. | Adjust the SQL limits and tests; configure trusted peer attribution at staging. |
| A-007 | Keep a shared staff Auth identity usable while another enabled tenant membership needs it. Suspend and reinstate only the affected tenant membership. | GoTrue bans apply to the whole user and a tenant suspension must preserve unrelated assignments. | Isolate staff identities per business if the Owner changes this rule. |
| A-008 | Apply holiday, weekend, peak, off-peak, then base rates to each local slot. Equal categories use the latest effective start. Buffer minutes reserve inventory without increasing the quoted duration. | The Owner specifies price categories and a buffer without precedence. | Adjust the quote ordering and boundary tests. |
| A-009 | Check-in uses the booking UUID or a QR carrying `bookey:booking:<uuid>` on the booked Colombo date. No-show opens at the start time. | S-04 owns the ticket design; staff need a scoped, deterministic code now. | Coordinate the final payload and timing policy with S-04 and update desk tests. |
| A-010 | Destination searches match the venue city, ignoring case and surrounding spaces. | City is the existing public location field. | Extend the public projection and filter tests when district or map discovery is scheduled. |
| A-011 | Synthetic email codes expire after five minutes, allow five guesses and allow resend after one minute. | WO-02 needs bounded verification before provider selection. | Review the SQL limits and their boundary tests when onboarding delivery. |
| A-012 | Synthetic tax is zero, the configured fee is due now and the base is due at the venue. | Actual tax and collection terms await approval. | Supply approved tax and collection rules before real quotes or payment. |
