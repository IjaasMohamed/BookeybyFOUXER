# Discovery, scheduling and tickets

Desk research, 7 December 2026. The cloud proxy returned HTTP CONNECT 403 for all seven vendor sites. The observations below come from public project READMEs read through GitHub. They describe particular implementations or users' workflows. Direct product walkthroughs, merchant screens, current fees and provider hold durations are **NOT RUN**.

| Reference | Observation from the source | Bookey decision |
| --- | --- | --- |
| BookMyShow | A teaching implementation exposes distinct shows and issued-ticket responses. It supplies no evidence of the provider’s hold length or fee calculation. [Ticketing example](https://github.com/hocyadav/spring-boot-book-my-show) | Keep hold expiry, itemized fees and the confirmed ticket distinct. Take commercial defaults from the Owner. |
| Playtomic | A community CLI lists clubs near a location, then checks a specific club/date and available time window. [Playtomic CLI](https://github.com/joshp123/padel-cli) | Start with venue/city discovery. Add resource/date availability in S-04. |
| Hudle | An independent court tracker distinguishes vacant, booked and blocked court time. [Occupancy tracker](https://github.com/atharvakedia/courts-tracker) | Use different calendar labels for a closure and a sale. Both must consume the same resource allocation. |
| Playo | A venue finder compares participants’ locations before choosing a court. [Venue finder](https://github.com/punchagan/playo-find-venue) | Put the city next to every venue name. Plan map/list parity. |
| Fresha and Booksy | A documented Fresha reconstruction separates service, professional, time and confirmation. A Booksy client visualizes returned slots across days. [Fresha reconstruction](https://github.com/adriancaravedo/fresha-venue-clone) · [Booksy calendar](https://github.com/northpl93/BooksyCalendar) | Plan resource-first day/week business calendars, a clear full-day state and a recap before confirmation. Merchant UX still needs pilot observation. |
| Skedda | A user's tennis venue opened specific court windows seven days ahead. This was a venue-specific rule. [Court scheduling account](https://github.com/ryanyz10/skedda_booking_bot) | Represent venue policy separately from the shared resource/time conflict constraint. |

The [product brief](../ops/PROJECT_BRIEF.md) supplies the Sri Lankan pilot, verification and payment requirements. All public fixtures and the generated court photograph are fictional.
