document.addEventListener("DOMContentLoaded", () => {
    const mapEl = document.getElementById("geotag-map");
    if (!mapEl || typeof L === "undefined") return;

    const defaultCoords = [10.3157, 123.8854]; // Cebu City
    const form = document.getElementById("audit-create-form");
    const searchInput = document.getElementById("place-search");
    const searchBtn = document.getElementById("btn-search-place");
    const resultsList = document.getElementById("search-results");
    const gpsBtn = document.getElementById("btn-use-gps");
    const statusEl = document.getElementById("geo-status");
    const pinError = document.getElementById("pin-error");

    const nameInput = document.getElementById("id_name");
    const addressInput = document.getElementById("id_address_text");
    const latInput = document.getElementById("id_latitude");   // hidden
    const lngInput = document.getElementById("id_longitude");  // hidden

    // Only auto-fill fields the user hasn't typed in themselves
    let nameTouched = false;
    let addressTouched = false;
    nameInput.addEventListener("input", () => { nameTouched = true; });
    addressInput.addEventListener("input", () => { addressTouched = true; });

    // Map (centered on Cebu, but no pin yet)
    const map = L.map("geotag-map").setView(defaultCoords, 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    const sakaPin = L.divIcon({
        className: "saka-map-pin",
        html: `<svg width="32" height="42" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg">
                 <path d="M16 1C7.716 1 1 7.716 1 16C1 27.25 16 40 16 40C16 40 31 27.25 31 16C31 7.716 24.284 1 16 1Z"
                       fill="#101010" stroke="#FFEA2D" stroke-width="2.5"/>
                 <circle cx="16" cy="16" r="6" fill="#FFEA2D"/>
               </svg>`,
        iconSize: [32, 42],
        iconAnchor: [16, 42],
    });

    let marker = null; // created on first pin

    function ensureMarker(latLng) {
        if (marker) {
            marker.setLatLng(latLng);
            return;
        }
        marker = L.marker(latLng, {
            draggable: true,
            icon: sakaPin,
            title: "Drag to adjust audit pin location",
        }).addTo(map);

        marker.on("dragend", () => {
            const pos = marker.getLatLng();
            setPin(pos.lat, pos.lng, null, true);
        });
    }

    function announce(message) {
        if (statusEl) statusEl.textContent = message;
    }

    let geocodeRequestId = 0;

    async function reverseGeocode(lat, lng) {
        const requestId = ++geocodeRequestId;
        try {
            const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
            const response = await fetch(url, { headers: { "Accept-Language": "en" } });
            if (!response.ok) throw new Error("Reverse geocode failed");

            const data = await response.json();
            if (requestId !== geocodeRequestId) return; // a newer pin was dropped; ignore

            if (data && data.display_name) {
                if (!addressTouched) addressInput.value = data.display_name;
                if (!nameTouched) nameInput.value = data.name || "";
                announce(`Pinned at ${data.display_name}`);
                return;
            }
        } catch (err) {
            if (requestId !== geocodeRequestId) return;
        }
        announce(`Pin set. Enter the street address manually if needed.`);
    }

    function setPin(lat, lng, zoomLevel = null, shouldReverseGeocode = true) {
        const fixedLat = Number(lat).toFixed(6);
        const fixedLng = Number(lng).toFixed(6);

        latInput.value = fixedLat;
        lngInput.value = fixedLng;
        if (pinError) pinError.hidden = true;

        const latLng = [parseFloat(fixedLat), parseFloat(fixedLng)];
        ensureMarker(latLng);

        if (zoomLevel) {
            map.setView(latLng, zoomLevel);
        } else {
            map.panTo(latLng);
        }

        if (shouldReverseGeocode) {
            reverseGeocode(fixedLat, fixedLng);
        }
    }

    // 1. Click map to drop pin
    map.on("click", (e) => setPin(e.latlng.lat, e.latlng.lng, null, true));

    // 2. Place search (Nominatim, biased to Metro Cebu)
    async function searchPlaces() {
        const query = searchInput.value.trim();
        if (!query) return;

        announce("Searching locations...");
        resultsList.innerHTML = "";
        resultsList.hidden = true;

        const viewbox = "123.75,10.45,124.05,10.20";
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ph&viewbox=${viewbox}&limit=5&q=${encodeURIComponent(query)}`;

        try {
            const response = await fetch(url, { headers: { "Accept-Language": "en" } });
            if (!response.ok) throw new Error("Search failed");
            const places = await response.json();

            if (!places.length) {
                announce("No matching places found. Try a broader street or landmark name, or click the map directly.");
                return;
            }

            places.forEach((place) => {
                const li = document.createElement("li");
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "search-result-btn";
                btn.textContent = place.display_name;

                btn.addEventListener("click", () => {
                    const shortName = place.name || place.display_name.split(",")[0];
                    nameInput.value = shortName;
                    addressInput.value = place.display_name;
                    nameTouched = false;
                    addressTouched = false;
                    geocodeRequestId++; // cancel any pending reverse geocode
                    setPin(place.lat, place.lon, 17, false);
                    resultsList.hidden = true;
                    announce(`Selected ${shortName}`);
                });

                li.appendChild(btn);
                resultsList.appendChild(li);
            });

            resultsList.hidden = false;
            announce(`Found ${places.length} matching location(s). Select one below.`);
        } catch (err) {
            announce("Search unavailable right now. Click the map or use GPS instead.");
        }
    }

    searchBtn.addEventListener("click", searchPlaces);
    searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            searchPlaces();
        }
    });

    // 3. GPS
    gpsBtn.addEventListener("click", () => {
        if (!navigator.geolocation) {
            announce("Geolocation is not supported by your browser.");
            return;
        }

        gpsBtn.disabled = true;
        announce("Locating your current GPS position...");

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                gpsBtn.disabled = false;
                setPin(pos.coords.latitude, pos.coords.longitude, 18, true);
            },
            () => {
                gpsBtn.disabled = false;
                announce("Unable to access GPS. Allow browser location access or click the map manually.");
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    });

    // 4. Block submit if no pin was dropped
    if (form) {
        form.addEventListener("submit", (e) => {
            if (!latInput.value || !lngInput.value) {
                e.preventDefault();
                if (pinError) pinError.hidden = false;
                announce("Please drop a pin on the map first.");
                mapEl.scrollIntoView({ behavior: "smooth", block: "center" });
            }
        });
    }
});