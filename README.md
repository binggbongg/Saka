# Saka — Crowdsourced Micro-Accessibility Mapping for Inclusive Urban Navigation

**Saka** is a web-based crowdsourced accessibility directory designed to help persons with disabilities (PWDs), senior citizens, and caregivers check the physical accessibility of public establishments in the Philippines before visiting.

By collecting geotagged micro-accessibility indicators aligned with **Batas Pambansa Blg. 344 (Accessibility Law)**, Saka bridges the information gap left by mainstream navigation apps and empowers mobility-impaired citizens to make informed, independent travel decisions.

---

## Key Features & Current Status

* **User Authentication & Contributor Profiles (`apps.accounts`, `apps.user_profile`):** Registration, login/logout session handling, and a contributor profile page displaying account info and personal audit history.
* **Geotagged Establishment Auditor (`apps.audits` + Leaflet.js):** Interactive Leaflet.js map with place search (OpenStreetMap Nominatim), one-tap GPS location detection, click/drag pin adjustment, and a standardized 5-point accessibility checklist:
  1. Step-free or ramped main entrance
  2. Accessible doorway width / clearance
  3. Functional elevator access
  4. Dedicated PWD accessible restroom
  5. Tactile / high-contrast directional signage
* **Community Audits Feed & Audited Directory:** Combines relational queries (`INNER JOIN` via `select_related` for the chronological activity feed and `SUBQUERY` via `Subquery` to filter unique audited establishments).
* **Peer Verification & Photo Evidence:** Supports attaching photo evidence URLs and recording community verifications (`verified`, `upvote`, or `flagged`) on individual audit detail pages.
* **High-Contrast Accessible UI:** Sharp-cornered `#FFEA2D` (yellow) and `#101010` (charcoal) visual system with ARIA live status regions and keyboard-accessible controls.

---

## Scope & Limitations

* **Destination-Only Directory:** Saka evaluates static, semi-permanent architectural accessibility of establishments—it does not provide turn-by-turn sidewalk routing or track temporary obstacles (such as road repairs).
* **Community-Driven & Informational:** Verification relies on peer consensus and admin moderation via Django Admin rather than automated sensors or official municipal citations under BP 344.
* **Connectivity Required:** Requires an active internet connection to load CARTO/OpenStreetMap map tiles, run geocoding searches, and connect to the PostgreSQL database.

---

## Tech Stack

* **Backend:** Python 3.11+, Django
* **Database:** PostgreSQL (Supabase)
* **Frontend & Mapping:** HTML5, Modular CSS, Vanilla JavaScript, Leaflet.js (`1.9.4`), CARTO Voyager Tiles, OpenStreetMap Nominatim