/**
 * Smart Agriculture - Universal Dynamic Location Autocomplete Engine
 * ==================================================================
 * Provides dynamic search-as-you-type autocomplete for all place/location
 * search fields across the application.
 *
 * Key Behaviors:
 * 1. Retrieves suggestions dynamically from the project's existing location
 *    and geocoding endpoints (/api/farmer/advisory-location/search,
 *    /api/location/search, and Open-Meteo geocoding fallback).
 * 2. Works for partial text prefixes (e.g. 'han', 'hand', 'bel', 'bag', 'rai', 'ban')
 *    with intelligent debouncing.
 * 3. Orders suggestions by relevance with exact and prefix matches appearing first.
 * 4. Displays place hierarchy (e.g. "Handigund — Raibag, Belagavi, Karnataka, India").
 * 5. Shows small loading indicator, "No matching places found", and real error states.
 * 6. Single-click / Enter key selection populates the field, closes the dropdown,
 *    and preserves full location metadata (lat, lon, hierarchy, etc.) without requiring
 *    manual coordinate entry.
 * 7. Full keyboard navigation (ArrowUp, ArrowDown, Enter, Escape).
 */

(function () {
  "use strict";

  const _CACHE = new Map();
  const DEBOUNCE_MS = 220;

  /* Helper: escape HTML */
  function escHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  /* Helper: highlight matched query in text */
  function highlightMatch(text, query) {
    if (!query || !text) return escHtml(text);
    const escaped = query.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");
    return escHtml(text).replace(regex, '<span class="smart-place-hl">$1</span>');
  }

  /* Helper: rank suggestions by relevance so closest/exact prefix matches appear first */
  function rankMatches(items, query) {
    if (!query) return items;
    const qLow = query.toLowerCase().trim();

    return items.slice().sort((a, b) => {
      const aName = (a.name || "").toLowerCase();
      const bName = (b.name || "").toLowerCase();

      function getScore(name, item) {
        if (name === qLow) return 0;
        if (name.startsWith(qLow)) return 1;
        const words = name.replace(/[-_]/g, " ").split(" ");
        if (words.some(w => w.startsWith(qLow))) return 2;
        const aliases = (item.aliases || []).map(x => x.toLowerCase());
        if (aliases.some(al => al.startsWith(qLow))) return 3;
        if (name.includes(qLow)) return 4;
        const detail = (item.location_detail || item.sub || "").toLowerCase();
        if (detail.includes(qLow)) return 5;
        return 6;
      }

      const scoreA = getScore(aName, a);
      const scoreB = getScore(bName, b);

      if (scoreA !== scoreB) return scoreA - scoreB;
      return aName.length - bName.length;
    });
  }

  /* Helper: get auth token if present */
  function getAuthToken() {
    try {
      return sessionStorage.getItem("sa_token") || "";
    } catch (e) {
      return "";
    }
  }

  /* ==========================================================================
     CORE DYNAMIC LOCATION FETCHER
     ========================================================================== */
  async function fetchDynamicLocations(query) {
    const q = (query || "").trim();
    if (q.length < 2) return [];

    const cacheKey = q.toLowerCase();
    if (_CACHE.has(cacheKey)) {
      return _CACHE.get(cacheKey);
    }

    const token = getAuthToken();
    const headers = token ? { "Authorization": `Bearer ${token}` } : {};

    const fetchWithTimeout = (url, opts, ms) => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), ms);
      return fetch(url, Object.assign({}, opts, { signal: ctrl.signal })).finally(() => clearTimeout(t));
    };

    const normalizeAlias = (s) => String(s || "").toLowerCase()
      .replace(/bagalakote|bagalkote|bagalakot/g, "bagalkot")
      .replace(/belgaum/g, "belagavi")
      .replace(/mysore/g, "mysuru")
      .replace(/bijapur/g, "vijayapura")
      .replace(/bellary/g, "ballari")
      .replace(/gulbarga/g, "kalaburagi")
      .replace(/shimoga/g, "shivamogga")
      .replace(/tumkur/g, "tumakuru")
      .replace(/hubli/g, "hubballi")
      .trim();

    const parts = q.split(",").map(p => p.trim()).filter(p => p.length >= 2);
    const primaryPart = parts[0] || q;
    const secondaryPart = parts.length > 1 ? normalizeAlias(parts[1]) : "";
    const pNorm = normalizeAlias(primaryPart);

    const collected = [];
    const seenKeys = new Set();
    const addResult = (r, defaultSrc) => {
      const name = r.name || "";
      const detail = r.location_detail || r.sub || "";
      const key = `${name.toLowerCase()}|${detail.toLowerCase()}`;
      if (!name || seenKeys.has(key)) return;
      seenKeys.add(key);
      collected.push({
        name,
        village: r.village || "",
        taluk: r.taluk || "",
        district: r.district || "",
        location_detail: detail,
        sub: detail,
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        lat: Number(r.latitude),
        lon: Number(r.longitude),
        source: r.source || defaultSrc || "karnataka_dataset"
      });
    };

    // Fire local backend search AND (when comma-separated) Karnataka Nominatim IN PARALLEL with short timeouts
    const tasks = [];
    const localQuery = secondaryPart ? pNorm : (pNorm || q);
    tasks.push(
      fetchWithTimeout(`/api/location/search?q=${encodeURIComponent(localQuery)}`, { headers }, 2200)
        .then(r => (r.ok ? r.json() : null))
        .then(d => { (d && d.results || []).forEach(x => addResult(x, "karnataka_dataset")); })
        .catch(() => {})
    );
    if (!secondaryPart && q.toLowerCase() !== localQuery.toLowerCase()) {
      tasks.push(
        fetchWithTimeout(`/api/location/search?q=${encodeURIComponent(q)}`, { headers }, 2200)
          .then(r => (r.ok ? r.json() : null))
          .then(d => { (d && d.results || []).forEach(x => addResult(x, "karnataka_dataset")); })
          .catch(() => {})
      );
    }

    if (secondaryPart) {
      tasks.push(
        fetchWithTimeout(`/api/location/search?q=${encodeURIComponent(secondaryPart)}`, { headers }, 2200)
          .then(r => (r.ok ? r.json() : null))
          .then(d => { (d && d.results || []).forEach(x => addResult(x, "karnataka_dataset")); })
          .catch(() => {})
      );
      const geoQuery = `${primaryPart} ${secondaryPart} Karnataka`;
      tasks.push(
        fetchWithTimeout(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=in&q=${encodeURIComponent(geoQuery)}`, { headers: { "Accept": "application/json" } }, 2800)
          .then(r => (r.ok ? r.json() : null))
          .then(json => {
            (json || []).forEach(r => {
              const addr = r.address || {};
              const st = String(addr.state || "");
              if (st && !st.toLowerCase().includes("karnataka")) return;
              const nm = r.name || addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city || primaryPart;
              const taluk = addr.county || addr.subdistrict || addr.town || addr.city || "";
              const dist = addr.state_district || addr.district || addr.city || "";
              const hierarchy = [taluk, dist, "Karnataka"].filter((v, i, a) => v && a.indexOf(v) === i).join(" → ");
              addResult({
                name: nm,
                village: addr.village || addr.suburb || "",
                taluk,
                district: dist,
                location_detail: hierarchy || "Karnataka",
                latitude: Number(r.lat),
                longitude: Number(r.lon),
                source: "nominatim_karnataka"
              }, "nominatim_karnataka");
            });
          })
          .catch(() => {})
      );
    }

    await Promise.allSettled(tasks);

    // If still empty (e.g. single-word small locality not in DB), quick Nominatim fallback
    if (collected.length === 0) {
      try {
        const geoQuery = `${primaryPart} Karnataka`;
        const res = await fetchWithTimeout(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=in&q=${encodeURIComponent(geoQuery)}`, { headers: { "Accept": "application/json" } }, 2500);
        if (res.ok) {
          const json = await res.json();
          (json || []).forEach(r => {
            const addr = r.address || {};
            const st = String(addr.state || "");
            if (st && !st.toLowerCase().includes("karnataka")) return;
            const nm = r.name || addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city || primaryPart;
            const taluk = addr.county || addr.subdistrict || addr.town || addr.city || "";
            const dist = addr.state_district || addr.district || addr.city || "";
            const hierarchy = [taluk, dist, "Karnataka"].filter((v, i, a) => v && a.indexOf(v) === i).join(" → ");
            addResult({
              name: nm,
              village: addr.village || addr.suburb || "",
              taluk,
              district: dist,
              location_detail: hierarchy || "Karnataka",
              latitude: Number(r.lat),
              longitude: Number(r.lon),
              source: "nominatim_karnataka"
            }, "nominatim_karnataka");
          });
        }
      } catch (err) {}
    }

    if (collected.length > 0) {
      const sorted = rankMatches(collected, primaryPart).sort((a, b) => {
        const scoreItem = (it) => {
          const blob = normalizeAlias(`${it.name} ${it.taluk} ${it.district} ${it.location_detail}`);
          let s = 0;
          if (blob.includes(pNorm)) s += 2;
          if (secondaryPart && blob.includes(secondaryPart)) s += 4;
          if (normalizeAlias(it.name) === pNorm) s += 2;
          return s;
        };
        return scoreItem(b) - scoreItem(a);
      });
      _CACHE.set(cacheKey, sorted);
      return sorted;
    }

    return [];

    return [];
  }

  /* ==========================================================================
     PUBLIC SMART PLACES AUTOCOMPLETE ENGINE
     ========================================================================== */
  const SmartAgriPlaces = {
    fetch: fetchDynamicLocations,

    /**
     * Attach dynamic search-as-you-type autocomplete to an input field.
     *
     * @param {Object} opts
     * @param {HTMLElement|string} opts.input - Search input element or selector
     * @param {HTMLElement|string} [opts.dropdown] - Dropdown container element or selector
     * @param {Function} [opts.onSelect] - Callback when location is selected: (item, formattedValue)
     * @param {Function} [opts.formatValue] - Custom string formatter for input value
     */
    attach(opts) {
      const inputEl = typeof opts.input === "string" ? document.querySelector(opts.input) : opts.input;
      if (!inputEl) return null;

      if (inputEl._smartPlaceAttached) return inputEl._smartPlaceAttached;

      let dropdownEl = null;
      if (opts.dropdown) {
        dropdownEl = typeof opts.dropdown === "string" ? document.querySelector(opts.dropdown) : opts.dropdown;
      }

      if (!dropdownEl) {
        dropdownEl = document.createElement("div");
        dropdownEl.className = "smart-place-dropdown";
        dropdownEl.style.display = "none";

        const parent = inputEl.parentElement;
        if (parent && window.getComputedStyle(parent).position === "static") {
          parent.style.position = "relative";
        }
        inputEl.insertAdjacentElement("afterend", dropdownEl);
      }

      let activeIndex = -1;
      let currentItems = [];
      let debounceTimer = null;
      let abortId = 0;
      let isSelecting = false;

      const formatValue = typeof opts.formatValue === "function" ? opts.formatValue : (item) => item.name;

      function renderItems(items, query = "") {
        currentItems = items || [];
        activeIndex = -1;

        if (!currentItems.length) {
          dropdownEl.innerHTML = `
            <div class="smart-place-empty">
              <i class="fa-solid fa-location-dot" style="color:#94a3b8;margin-right:6px"></i>
              No matching Karnataka places found.
            </div>
          `;
          dropdownEl.style.display = "block";
          return;
        }

        const html = currentItems.map((item, idx) => {
          let hierarchyStr = item.formatted_hierarchy || item.location_detail || "";
          if (!hierarchyStr.includes("→")) {
            const parts = [item.name];
            if (item.taluk && item.taluk.toLowerCase() !== item.name.toLowerCase()) parts.push(item.taluk);
            if (item.district && item.district.toLowerCase() !== (item.taluk || "").toLowerCase() && item.district.toLowerCase() !== item.name.toLowerCase()) parts.push(item.district);
            parts.push("Karnataka");
            hierarchyStr = parts.join(" → ");
          }

          let placeTitle = item.name;
          let tailHierarchy = "";
          if (hierarchyStr.startsWith(placeTitle + " → ")) {
            tailHierarchy = hierarchyStr.slice((placeTitle + " → ").length);
          } else if (hierarchyStr.includes(" → ")) {
            const splitParts = hierarchyStr.split(" → ");
            placeTitle = splitParts[0];
            tailHierarchy = splitParts.slice(1).join(" → ");
          } else {
            tailHierarchy = "Karnataka";
          }

          return `
            <div class="smart-place-item" data-idx="${idx}" role="option" tabindex="-1">
              <div class="smart-place-icon" style="background:#e8f5e9;color:#2e7d32;">
                <i class="fa-solid fa-location-dot"></i>
              </div>
              <div class="smart-place-info" style="flex:1;min-width:0;">
                <div class="smart-place-title-row" style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;font-size:0.88rem;">
                  <b class="smart-place-name" style="color:#0f172a;font-weight:700;">${highlightMatch(placeTitle, query)}</b>
                  <span class="smart-place-arrow" style="color:#16a34a;font-weight:700;margin:0 2px;">→</span>
                  <span class="smart-place-hierarchy" style="color:#475569;font-size:0.83rem;">${escHtml(tailHierarchy)}</span>
                </div>
              </div>
            </div>
          `;
        }).join("");

        dropdownEl.innerHTML = html;
        dropdownEl.style.display = "block";

        dropdownEl.querySelectorAll(".smart-place-item").forEach(el => {
          el.addEventListener("mousedown", (e) => e.preventDefault());
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            const idx = Number(el.dataset.idx);
            selectItem(currentItems[idx]);
          });
        });
      }

      function renderLoading() {
        dropdownEl.innerHTML = `
          <div class="smart-place-loading">
            <i class="fa-solid fa-spinner fa-spin"></i> Searching Karnataka locations…
          </div>
        `;
        dropdownEl.style.display = "block";
      }

      function renderError(msg) {
        dropdownEl.innerHTML = `
          <div class="smart-place-error">
            <i class="fa-solid fa-triangle-exclamation"></i> ${escHtml(msg || "Location service temporarily unavailable.")}
          </div>
        `;
        dropdownEl.style.display = "block";
      }

      function selectItem(item) {
        if (!item) return;
        isSelecting = true;
        const val = formatValue(item);

        // Populate search field directly with the selected place name
        inputEl.value = val;
        inputEl._selectedLocation = item;

        // Close dropdown
        dropdownEl.style.display = "none";
        dropdownEl.innerHTML = "";
        clearTimeout(debounceTimer);

        // Dispatch change event
        inputEl.dispatchEvent(new Event("change", { bubbles: true }));

        // Callback with full location object
        if (typeof opts.onSelect === "function") {
          opts.onSelect(item, val);
        }

        setTimeout(() => {
          isSelecting = false;
        }, 300);
      }

      function handleInput() {
        if (isSelecting) return;
        const q = inputEl.value.trim();
        clearTimeout(debounceTimer);
        const thisId = ++abortId;

        if (q.length < 2) {
          dropdownEl.style.display = "none";
          dropdownEl.innerHTML = "";
          return;
        }

        renderLoading();

        debounceTimer = setTimeout(async () => {
          if (inputEl.value.trim() !== q) return;
          try {
            const results = await fetchDynamicLocations(q);
            if (thisId !== abortId || inputEl.value.trim() !== q) return;
            renderItems(results, q);
          } catch (err) {
            if (thisId !== abortId || inputEl.value.trim() !== q) return;
            renderError("Location service temporarily unavailable. Please retry.");
          }
        }, DEBOUNCE_MS);
      }

      function handleKeydown(e) {
        if (dropdownEl.style.display === "none") return;

        const items = dropdownEl.querySelectorAll(".smart-place-item");
        if (!items.length) return;

        if (e.key === "ArrowDown") {
          e.preventDefault();
          activeIndex = (activeIndex + 1) % items.length;
          updateActiveItem(items);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          activeIndex = (activeIndex - 1 + items.length) % items.length;
          updateActiveItem(items);
        } else if (e.key === "Enter") {
          if (activeIndex >= 0 && activeIndex < currentItems.length) {
            e.preventDefault();
            selectItem(currentItems[activeIndex]);
          }
        } else if (e.key === "Escape") {
          dropdownEl.style.display = "none";
        }
      }

      function updateActiveItem(items) {
        items.forEach((item, idx) => {
          if (idx === activeIndex) {
            item.classList.add("active");
            item.scrollIntoView({ block: "nearest" });
          } else {
            item.classList.remove("active");
          }
        });
      }

      inputEl.addEventListener("input", handleInput);
      inputEl.addEventListener("keydown", handleKeydown);
      inputEl.addEventListener("focus", () => {
        if (inputEl.value.trim().length >= 2) handleInput();
      });

      const outsideClickHandler = (e) => {
        if (!dropdownEl.contains(e.target) && e.target !== inputEl) {
          dropdownEl.style.display = "none";
        }
      };
      document.addEventListener("click", outsideClickHandler);

      const controller = {
        input: inputEl,
        dropdown: dropdownEl,
        selectItem,
        close: () => { dropdownEl.style.display = "none"; },
        destroy: () => {
          inputEl.removeEventListener("input", handleInput);
          inputEl.removeEventListener("keydown", handleKeydown);
          document.removeEventListener("click", outsideClickHandler);
          delete inputEl._smartPlaceAttached;
        }
      };

      inputEl._smartPlaceAttached = controller;
      return controller;
    },

    /* ==========================================================================
       AUTO-ATTACH TO ALL LOCATION SEARCH FIELDS
       ========================================================================== */
    initAuto() {
      // 1. Weather Location Search (#wxSearchInput)
      const wxInput = document.getElementById("wxSearchInput");
      const wxDropdown = document.getElementById("wxSearchDropdown");
      if (wxInput && wxDropdown && !wxInput._smartPlaceAttached) {
        this.attach({
          input: wxInput,
          dropdown: wxDropdown,
          onSelect: (item) => {
            if (typeof window.wxSelectPlace === "function") {
              window.wxSelectPlace(
                item.name,
                item.location_detail || item.sub,
                item.latitude || item.lat,
                item.longitude || item.lon
              );
            }
          }
        });
      }

      // 2. AI Crop Match Location (#cmLocation)
      const cmInput = document.getElementById("cmLocation");
      const cmDropdown = document.getElementById("cmSuggestions");
      if (cmInput && cmDropdown && !cmInput._smartPlaceAttached) {
        this.attach({
          input: cmInput,
          dropdown: cmDropdown,
          onSelect: (item) => {
            const note = document.getElementById("cmLocationNote");
            const hierarchy = item.location_detail || item.sub || "Karnataka";
            if (note) {
              note.textContent = `Selected: ${item.name} (${hierarchy}). Coordinates resolved on server.`;
            }
            if (window.state && window.state.cropmatch) {
              window.state.cropmatch.location = item.name;
              window.state.cropmatch.locationObj = item;
            }
          }
        });
      }

      // 3. Personal Farmer Advisory Location (#paLocation)
      const paInput = document.getElementById("paLocation");
      const paDropdown = document.getElementById("paLocResults");
      if (paInput && paDropdown && !paInput._smartPlaceAttached) {
        this.attach({
          input: paInput,
          dropdown: paDropdown,
          onSelect: (item) => {
            const hint = document.getElementById("paLocHint");
            const hierarchy = item.location_detail || item.sub || "Karnataka";
            if (hint) {
              hint.textContent = `Selected: ${item.name} — ${hierarchy}. Coordinates resolve automatically.`;
            }
            if (window.__paState) {
              window.__paState.location = item;
            }
          }
        });
      }

      // 4. Registration Location (#location)
      const regInput = document.getElementById("location");
      if (regInput && !regInput._smartPlaceAttached && document.getElementById("group-location")) {
        this.attach({
          input: regInput,
          formatValue: (item) => `${item.name}${item.location_detail ? " — " + item.location_detail : ""}`,
          onSelect: () => {}
        });
      }

      // 5. Community Farmer Question Location (#commNewLocation)
      const commLocInput = document.getElementById("commNewLocation");
      if (commLocInput && !commLocInput._smartPlaceAttached) {
        this.attach({
          input: commLocInput,
          formatValue: (item) => `${item.name}${item.location_detail ? " — " + item.location_detail : ""}`,
          onSelect: () => {}
        });
      }
    }
  };

  // Expose globally
  window.SmartAgriPlaces = SmartAgriPlaces;
  window.WX_PLACES_DB = window.WX_PLACES_DB || [];

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => SmartAgriPlaces.initAuto());
  } else {
    SmartAgriPlaces.initAuto();
  }

  window.addEventListener("hashchange", () => setTimeout(() => SmartAgriPlaces.initAuto(), 150));
  document.addEventListener("click", () => setTimeout(() => SmartAgriPlaces.initAuto(), 100));
  setInterval(() => SmartAgriPlaces.initAuto(), 1200);
})();
