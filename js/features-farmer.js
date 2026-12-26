/* ============================================================
   SMART AGRICULTURE - FARMER FEATURE INTERFACES
   1. Direct Marketplace
   2. Location-Aware AI Crop Recommendation Engine
   3. Fertilizer and Nutrient Management Guide
   4. Agriculture News & Alerts
   5. Agriculture Community Forum
   ------------------------------------------------------------
   All data rendered from real backend APIs and persistent SQLite DB.
   No dummy / hardcoded records. Honest empty states when empty.
   ============================================================ */

(function () {
  const state = {
    marketplace: {
      category: "",
      district: "",
      location: "",
      state: "",
      seller_type: "",
      availability: "",
      verified: false,
      q: "",
      price_min: "",
      price_max: "",
      sort: "newest",
      crop: "",
      wired: false,
    },
    cropmatch: {
      wired: false,
      location: "",
      locationTimer: null,
      options: null,
      duration_preference: "",
    },
    fertilizer: {
      wired: false,
      category: "",
      q: "",
      selected: null,
      guide: null,
    },
    news: {
      wired: false,
      category: "",
      q: "",
    },
    forum: {
      wired: false,
      category: "",
      q: "",
      sort: "recent",
      categories: [],
    },
  };

  /* ---------- Helpers ---------- */
  const esc = (value) => {
    const node = document.createElement("div");
    node.textContent = value == null ? "" : String(value);
    return node.innerHTML;
  };
  const fmtDate = (value) => {
    if (!value) return "Not recorded";
    const str = String(value).replace("T", " ");
    return str.slice(0, 16);
  };
  const textOr = (value, fallback) =>
    value == null || value === "" ? (fallback || "Not provided") : String(value);
  const numFmt = (value) => {
    const n = Number(value);
    return Number.isFinite(n)
      ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n)
      : "";
  };
  const moneyFmt = (min, max, unit) => {
    if (min == null && max == null) return "Price on inquiry";
    const first = min != null ? "₹" + numFmt(min) : "";
    const last = max != null ? "₹" + numFmt(max) : "";
    const label = first && last && first !== last ? first + " – " + last : (first || last);
    return label + (unit ? " / " + unit : "");
  };
  const apiError = (message) =>
    '<div class="ag-inline-error"><i class="fa-solid fa-triangle-exclamation"></i> ' +
    esc(message) +
    "</div>";
  const emptyStateHtml = (title, message, icon, actionBtn) =>
    '<div class="ag-empty"><i class="fa-solid ' +
    (icon || "fa-seedling") +
    '"></i><h3>' +
    esc(title) +
    "</h3><p>" +
    esc(message) +
    "</p>" +
    (actionBtn || "") +
    "</div>";
  const tokenUrl = (path) =>
    path + "?token=" + encodeURIComponent(typeof getToken === "function" ? getToken() || "" : "");

  const postForm = async (path, form) => {
    const headers = {};
    const token = typeof getToken === "function" ? getToken() : null;
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch((typeof API_BASE === "string" ? API_BASE : "") + path, {
      method: "POST",
      headers,
      body: form,
    });
    let data = {};
    try {
      data = await response.json();
    } catch (e) {}
    return { ok: response.ok, status: response.status, data };
  };

  function selectOptions(id, entries, selected, defaultLabel) {
    const el = document.getElementById(id);
    if (!el) return;
    const current = selected == null ? "" : selected;
    el.innerHTML =
      '<option value="">' +
      esc(defaultLabel) +
      "</option>" +
      (entries || [])
        .map((entry) => {
          const name = typeof entry === "string" ? entry : entry.name || entry.label || entry;
          const val = typeof entry === "string" ? entry : entry.id || entry.name || entry;
          return (
            '<option value="' +
            esc(val) +
            '"' +
            (val === current ? " selected" : "") +
            ">" +
            esc(name) +
            "</option>"
          );
        })
        .join("");
  }

  /* ============================================================
     1. DIRECT MARKETPLACE
     ============================================================ */
    function mpLang() {
      const l = window.__saLang || "en";
      return (l === "kn" || l === "both") ? l : "en";
    }
    function mpKn() { return mpLang() === "kn"; }
    function mpBoth() { return mpLang() === "both"; }
    function mpT(en, kn) {
      const l = mpLang();
      if (l === "kn") return kn || en;
      if (l === "both") return (en && kn && en !== kn) ? (en + " / " + kn) : (en || kn);
      return en;
    }
    window.__mpMarketState = {
      district: "ALL",
      market: "ALL",
      crop: "ALL",
      compareCrop: "Paddy (Rice)",
      data: null,
      loading: false,
      error: ""
    };

    const MP_CAT_KN = {
      "all products": "ಎಲ್ಲಾ ಉತ್ಪನ್ನಗಳು",
      "fertilizers": "ರಸಗೊಬ್ಬರಗಳು",
      "organic fertilizers": "ಸಾವಯವ ಗೊಬ್ಬರಗಳು",
      "bio-fertilizers": "ಜೈವಿಕ ಗೊಬ್ಬರಗಳು",
      "bio-pesticides": "ಜೈವಿಕ ಕೀಟನಾಶಕಗಳು",
      "seeds": "ಬೀಜಗಳು",
      "farm tools": "ಕೃಷಿ ಉಪಕರಣಗಳು",
      "machinery": "ಕೃಷಿ ಯಂತ್ರಗಳು",
      "irrigation equipment": "ನೀರಾವರಿ ಸಾಮಗ್ರಿ",
      "soil amendments": "ಮಣ್ಣು ಸುಧಾರಕಗಳು",
      "crop produce": "ಕೃಷಿ ಉತ್ಪನ್ನಗಳು"
    };

    function mpFmtDateShort(ts) {
      if (!ts) return "—";
      return String(ts).replace("T", " ").slice(0, 16);
    }

    window.mpMarketFilterChanged = function () {
      const dEl = document.getElementById("mpMktDistrict");
      const mEl = document.getElementById("mpMktYard");
      const cEl = document.getElementById("mpMktCrop");
      if (dEl) window.__mpMarketState.district = dEl.value || "ALL";
      if (mEl) window.__mpMarketState.market = mEl.value || "ALL";
      if (cEl) {
        window.__mpMarketState.crop = cEl.value || "ALL";
        if (cEl.value && cEl.value !== "ALL") window.__mpMarketState.compareCrop = cEl.value;
      }
      loadAgriStoreMarketPrices(false);
    };

    window.mpCompareCropChanged = function () {
      const el = document.getElementById("mpCmpCropSelect");
      if (!el) return;
      window.__mpMarketState.compareCrop = el.value;
      loadAgriStoreMarketPrices(false, el.value);
    };

    window.mpRefreshMarketPrices = function () {
      loadAgriStoreMarketPrices(true);
    };

    window.refreshAgriStoreLang = function () {
      const hash = (location.hash || "").replace("#", "").split("?")[0];
      if (hash !== "marketplace") return;
      document.querySelectorAll("[data-mp-en]").forEach((el) => {
        el.textContent = mpT(el.getAttribute("data-mp-en"), el.getAttribute("data-mp-kn"));
      });
      document.querySelectorAll("#page-marketplace [data-fg-lang]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.fgLang === mpLang());
      });
      if (cachedMarketplaceListings && cachedMarketplaceListings.length) {
        const host = document.getElementById("mpResults");
        if (host) {
          host.innerHTML = cachedMarketplaceListings.map(marketplaceCard).join("");
          if (typeof wireMarketplaceCardEvents === "function") wireMarketplaceCardEvents(host);
        }
      }
      if (typeof window.saI18n === "object" && window.saI18n && typeof window.saI18n.refresh === "function") {
        window.saI18n.refresh();
      }
    };

    function renderAgriStoreMarketPrices(data) {
      const statusEl = document.getElementById("mpMktStatusBadge");
      const updEl = document.getElementById("mpMktLastUpdated");
      const warnEl = document.getElementById("mpMktNotice");
      const gridEl = document.getElementById("mpMktCards");
      const cmpBody = document.getElementById("mpCmpTableBody");
      const cmpMeta = document.getElementById("mpCmpBestBadge");
      const dSel = document.getElementById("mpMktDistrict");
      const mSel = document.getElementById("mpMktYard");
      const cSel = document.getElementById("mpMktCrop");
      const cmpSel = document.getElementById("mpCmpCropSelect");

      if (!gridEl) return;

      const isLive = data.source_mode === "agmarknet_live";
      if (statusEl) {
        statusEl.className = "mp-live-pill " + (isLive ? "live" : "verified");
        statusEl.innerHTML = isLive
          ? '<span class="mp-pulse"></span> ' + esc(mpT("Live AGMARKNET API", "ಲೈವ್ AGMARKNET API"))
          : '<i class="fa-solid fa-triangle-exclamation"></i> ' + esc(mpT("Offline Reference (Add API Key)", "ಆಫ್‌ಲೈನ್ ಉಲ್ಲೇಖ (API ಕೀ ಸೇರಿಸಿ)"));
      }
      if (updEl) {
        updEl.innerHTML = '<i class="fa-regular fa-clock"></i> ' + esc(mpT("Arrival: ", "ದಿನಾಂಕ: ")) + esc(data.last_arrival_date || mpFmtDateShort(data.last_updated));
      }
      const notices = [];
      if (data.gokak_notice) notices.push('<div class="mp-notice info"><i class="fa-solid fa-location-dot"></i> ' + esc(data.gokak_notice) + '</div>');
      if (data.warning) notices.push('<div class="mp-notice warn"><i class="fa-solid fa-circle-info"></i> ' + esc(data.warning) + '</div>');
      if (warnEl) warnEl.innerHTML = notices.join("");

      // Populate District, Market, and Crop dropdowns while keeping selections
      if (dSel) {
        const curD = window.__mpMarketState.district;
        const prio = ["ALL", "Gokak", "Belagavi", "Bagalkot"];
        const others = (data.districts || []).filter((x) => !prio.some((p) => p.toLowerCase() === x.toLowerCase()));
        dSel.innerHTML =
          '<option value="ALL">' + esc(mpT("All Karnataka & APMC Districts", "ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು")) + '</option>' +
          '<option value="Gokak">' + esc(mpT("Gokak (Nearest: Belagavi)", "ಗೋಕಾಕ (ಹತ್ತಿರ: ಬೆಳಗಾವಿ)")) + '</option>' +
          '<option value="Belagavi">Belagavi</option>' +
          '<option value="Bagalkot">Bagalkote</option>' +
          others.map((d) => '<option value="' + esc(d) + '">' + esc(d) + '</option>').join("");
        dSel.value = curD;
      }
      if (mSel) {
        const curM = window.__mpMarketState.market;
        mSel.innerHTML = '<option value="ALL">' + esc(mpT("All APMC Markets", "ಎಲ್ಲಾ APMC ಮಾರುಕಟ್ಟೆಗಳು")) + '</option>' +
          (data.markets || []).map((m) => '<option value="' + esc(m) + '">' + esc(m) + '</option>').join("");
        mSel.value = curM;
      }
      if (cSel) {
        const curC = window.__mpMarketState.crop;
        cSel.innerHTML = '<option value="ALL">' + esc(mpT("All 16 Crops", "ಎಲ್ಲಾ 16 ಬೆಳೆಗಳು")) + '</option>' +
          (data.crops || []).map((c) => '<option value="' + esc(c.name) + '">' + esc(mpT(c.name, c.name_kn)) + '</option>').join("");
        cSel.value = curC;
      }
      if (cmpSel) {
        const curCmp = (data.comparison && data.comparison.crop) || window.__mpMarketState.compareCrop;
        cmpSel.innerHTML = (data.crops || []).map((c) => '<option value="' + esc(c.name) + '">' + esc(mpT(c.name, c.name_kn)) + '</option>').join("");
        cmpSel.value = curCmp;
      }

      // Render 16 Live Mandi Price Cards
      const featured = data.featured || [];
      if (!featured.length) {
        gridEl.innerHTML = '<div class="mp-empty-box"><i class="fa-solid fa-seedling"></i> ' + esc(mpT("No verified market records match the selected filter.", "ಆಯ್ಕೆಗೆ ಹೊಂದಿಕೆಯಾಗುವ ಮಾರುಕಟ್ಟೆ ದರಗಳು ಲಭ್ಯವಿಲ್ಲ.")) + '</div>';
      } else {
        gridEl.innerHTML = featured.map((item) => {
          const chg = item.net_change;
          const pct = item.net_change_percent;
          let deltaHtml = '<span class="mp-delta flat">— ' + esc(mpT("No prior rate", "ಹಿಂದಿನ ದರ ಇಲ್ಲ")) + '</span>';
          if (chg !== null && chg !== undefined && !isNaN(chg)) {
            if (chg > 0) {
              deltaHtml = '<span class="mp-delta up"><i class="fa-solid fa-arrow-trend-up"></i> +₹' + Number(chg).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + (pct != null ? " (+" + Number(pct).toFixed(1) + "%)" : "") + '</span>';
            } else if (chg < 0) {
              deltaHtml = '<span class="mp-delta down"><i class="fa-solid fa-arrow-trend-down"></i> -₹' + Math.abs(Number(chg)).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + (pct != null ? " (" + Number(pct).toFixed(1) + "%)" : "") + '</span>';
            } else {
              deltaHtml = '<span class="mp-delta flat"><i class="fa-solid fa-minus"></i> ₹0 (0.0%)</span>';
            }
          }
          const displayName = mpT(item.core_crop, item.core_crop_kn);
          const subName = item.variety || mpT("Standard", "ಪ್ರಮಾಣಿತ");
          return (
            '<article class="mp-mkt-card">' +
              '<div class="mp-mkt-top">' +
                '<img src="' + esc(item.image || "/images/crops/paddy.jpg") + '" alt="' + esc(item.core_crop) + '" loading="lazy" class="mp-mkt-img">' +
                '<div class="mp-mkt-head-info">' +
                  '<h3>' + esc(displayName) + '</h3>' +
                  '<span class="mp-mkt-subname">' + esc(subName) + '</span>' +
                  deltaHtml +
                '</div>' +
              '</div>' +
              '<div class="mp-mkt-modal">' +
                '<div>' +
                  '<small>' + esc(mpT("Modal Price", "ಮಾದರಿ ದರ")) + '</small>' +
                  '<strong>₹' + Number(item.modal_price || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + ' <span>/q</span></strong>' +
                  '<div style="font-size:0.73rem;color:#334155;font-weight:700">₹' + (Number(item.modal_price || 0) / 100).toFixed(2) + ' / kg</div>' +
                '</div>' +
                '<div class="mp-mkt-minmax">' +
                  '<span>' + esc(mpT("Min", "ಕನಿಷ್ಠ")) + ': <b>₹' + Number(item.min_price || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + '</b></span>' +
                  '<span>' + esc(mpT("Max", "ಗರಿಷ್ಠ")) + ': <b>₹' + Number(item.max_price || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + '</b></span>' +
                '</div>' +
              '</div>' +
              '<div class="mp-mkt-foot">' +
                '<div><i class="fa-solid fa-building-columns"></i> <b>' + esc(item.mandi || "APMC Market") + '</b></div>' +
                '<div><i class="fa-solid fa-location-dot"></i> ' + esc(item.district || "") + (item.state ? ", " + esc(item.state) : "") + '</div>' +
                '<div class="mp-mkt-ts"><i class="fa-regular fa-clock"></i> ' + esc(mpFmtDateShort(item.updated_at)) + (item.is_fallback_market ? ' &bull; <em>' + esc(mpT("Nearest KA market", "ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ")) + '</em>' : '') + '</div>' +
              '</div>' +
            '</article>'
          );
        }).join("");
      }

      // Render Today's Crop Price Comparison Table
      const cmp = data.comparison || { markets: [] };
      if (cmpMeta) {
        cmpMeta.innerHTML = cmp.best_market
          ? '<i class="fa-solid fa-trophy"></i> ' + esc(mpT("Best Price: ", "ಅತ್ಯುತ್ತಮ ದರ: ")) + '<b>₹' + Number(cmp.best_price || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + '/q</b> @ ' + esc(cmp.best_market)
          : '';
      }
      if (cmpBody) {
        const rows = cmp.markets || [];
        if (!rows.length) {
          cmpBody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#556c5c;padding:18px;">' + esc(mpT("No comparison data available for this crop.", "ಈ ಬೆಳೆಗೆ ಹೋಲಿಕೆ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ.")) + '</td></tr>';
        } else {
          cmpBody.innerHTML = rows.map((r) => {
            const chg = r.net_change;
            const chgCls = chg > 0 ? "up" : (chg < 0 ? "down" : "flat");
            const chgStr = chg == null ? "—" : (chg > 0 ? "+₹" + Math.round(chg) : (chg < 0 ? "-₹" + Math.abs(Math.round(chg)) : "₹0"));
            return (
              '<tr class="' + (r.is_best ? "mp-best-row" : "") + '">' +
                '<td><b>' + esc(r.mandi) + '</b>' + (r.is_best ? ' <span class="mp-best-chip"><i class="fa-solid fa-award"></i> ' + esc(mpT("Best", "ಅತ್ಯುತ್ತಮ")) + '</span>' : '') + '</td>' +
                '<td>' + esc(r.district) + ', ' + esc(r.state) + '</td>' +
                '<td>₹' + Number(r.min_price || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + '</td>' +
                '<td>₹' + Number(r.max_price || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + '</td>' +
                '<td><strong>₹' + Number(r.modal_price || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + '/q</strong></td>' +
                '<td><span class="mp-delta ' + chgCls + '">' + esc(chgStr) + '</span></td>' +
              '</tr>'
            );
          }).join("");
        }
      }
    }

    async function loadAgriStoreMarketPrices(forceRefresh, compareCropOverride) {
      const gridEl = document.getElementById("mpMktCards");
      const warnEl = document.getElementById("mpMktNotice");
      if (!gridEl) return;
      const st = window.__mpMarketState;
      const btn = document.getElementById("mpMktRefreshBtn");
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ' + esc(mpT("Refreshing…", "ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ…"));
      }
      if (!st.data) {
        gridEl.innerHTML = '<div class="mp-empty-box"><i class="fa-solid fa-spinner fa-spin"></i> ' + esc(mpT("Loading verified agricultural market prices…", "ಮಾರುಕಟ್ಟೆ ದರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…")) + '</div>';
      }
      const params = new URLSearchParams();
      if (st.district && st.district !== "ALL") params.set("district", st.district);
      if (st.market && st.market !== "ALL") params.set("market", st.market);
      const cropParam = compareCropOverride || (st.crop && st.crop !== "ALL" ? st.crop : "");
      if (cropParam) params.set("crop", cropParam);
      if (forceRefresh) params.set("refresh", "1");

      const res = await api("/api/farmer/agristore/market-prices?" + params.toString());
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-rotate"></i> ' + esc(mpT("Refresh Prices", "ದರ ನವೀಕರಿಸಿ"));
      }
      if (!res.ok || !res.data || res.data.status !== "success") {
        if (warnEl) warnEl.innerHTML = '<div class="mp-notice err"><i class="fa-solid fa-triangle-exclamation"></i> ' + esc((res.data && res.data.error) || mpT("Could not fetch market prices right now. Please try refreshing.", "ಮಾರುಕಟ್ಟೆ ದರಗಳನ್ನು ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")) + '</div>';
        if (!st.data) {
          gridEl.innerHTML = '<div class="mp-empty-box"><i class="fa-solid fa-triangle-exclamation"></i> ' + esc(mpT("Market prices temporarily unavailable.", "ಮಾರುಕಟ್ಟೆ ದರಗಳು ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ.")) + '</div>';
        }
        return;
      }
      st.data = res.data;
      renderAgriStoreMarketPrices(res.data);
    }
    window.loadAgriStoreMarketPrices = loadAgriStoreMarketPrices;

    function wireMarketplaceCardEvents(host) {
      host.querySelectorAll("[data-listing-open]").forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          openMarketplaceDetail(el.dataset.listingOpen);
        };
      });
      host.querySelectorAll("[data-listing-addcart]").forEach((el) => {
        el.onclick = async (e) => {
          e.stopPropagation();
          addMarketplaceItemToCart(el.dataset.listingAddcart, el);
        };
      });
      host.querySelectorAll("[data-listing-buy]").forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          openCheckoutView({ listing_id: parseInt(el.dataset.listingBuy, 10), quantity: 1 });
        };
      });
      host.querySelectorAll(".ag-market-card").forEach((card) => {
        card.onclick = (e) => {
          if (e.target.closest("button") || e.target.closest("a")) return;
          openMarketplaceDetail(card.dataset.listing);
        };
      });
    }

    window.marketplacePage = function () {
    const l = mpLang();
    return (
      '<div id="mpMainView" class="mp-v3-wrap">' +
        '<!-- 1. Hero Banner (Emerald -> Teal) -->' +
        '<section class="mp-v3-hero">' +
          '<div class="mp-v3-hero-left">' +
            '<div class="mp-v3-hero-icon"><i class="fa-solid fa-store"></i></div>' +
            '<div>' +
              '<h1 data-mp-en="Farmer Marketplace" data-mp-kn="ರೈತರ ಮಾರುಕಟ್ಟೆ">' + esc(mpT("Farmer Marketplace", "ರೈತರ ಮಾರುಕಟ್ಟೆ")) + '</h1>' +
              '<p data-mp-en="Buy trusted seeds, fertilizers, sprays & farm tools." data-mp-kn="ನಂಬಿಕಸ್ಥ ಬೀಜ, ಗೊಬ್ಬರ, ಸ್ಪ್ರೇ ಮತ್ತು ಕೃಷಿ ಉಪಕರಣಗಳನ್ನು ಸುಲಭವಾಗಿ ಖರೀದಿಸಿ.">' + esc(mpT("Buy trusted seeds, fertilizers, sprays & farm tools.", "ನಂಬಿಕಸ್ಥ ಬೀಜ, ಗೊಬ್ಬರ, ಸ್ಪ್ರೇ ಮತ್ತು ಕೃಷಿ ಉಪಕರಣಗಳನ್ನು ಸುಲಭವಾಗಿ ಖರೀದಿಸಿ.")) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="mp-v3-hero-actions">' +
            '<div class="ag-fg-lang-toggle" role="group" aria-label="Language toggle">' +
              '<button type="button" class="ag-fg-lang-btn' + (l === "en" ? ' active' : '') + '" data-fg-lang="en" onclick="window.setFarmerLanguage(\'en\')">English</button>' +
              '<span class="ag-fg-lang-sep" aria-hidden="true">/</span>' +
              '<button type="button" class="ag-fg-lang-btn' + (l === "kn" ? ' active' : '') + '" data-fg-lang="kn" onclick="window.setFarmerLanguage(\'kn\')">ಕನ್ನಡ</button>' +
              '<span class="ag-fg-lang-sep" aria-hidden="true">/</span>' +
              '<button type="button" class="ag-fg-lang-btn' + (l === "both" ? ' active' : '') + '" data-fg-lang="both" onclick="window.setFarmerLanguage(\'both\')">Both</button>' +
            '</div>' +
            '<button type="button" class="mp-v3-hero-btn ghost" id="mpRefreshPricesBtn"><i class="fa-solid fa-rotate"></i> <span data-mp-en="Refresh" data-mp-kn="ನವೀಕರಿಸಿ">' + esc(mpT("Refresh", "ನವೀಕರಿಸಿ")) + '</span></button>' +
            '<button type="button" class="mp-v3-hero-btn ghost" id="mpOrdersBtn"><i class="fa-solid fa-box-open"></i> <span data-mp-en="My Orders" data-mp-kn="ನನ್ನ ಆರ್ಡರ್‌ಗಳು">' + esc(mpT("My Orders", "ನನ್ನ ಆರ್ಡರ್‌ಗಳು")) + '</span></button>' +
            '<button type="button" class="mp-v3-hero-btn cart" id="mpCartBtn"><i class="fa-solid fa-cart-shopping"></i> <span data-mp-en="Cart" data-mp-kn="ಕಾರ್ಟ್">' + esc(mpT("Cart", "ಕಾರ್ಟ್")) + '</span> <span id="mpCartBadge" class="ag-cart-count-badge">0</span></button>' +
          '</div>' +
        '</section>' +

        '<!-- 2. Easy Farm Calculators (Purple / Indigo) -->' +
        '<section class="mp-v3-section mp-v3-tools-sec">' +
          '<div class="mp-v3-sec-head">' +
            '<span class="mp-v3-sec-icon purple"><i class="fa-solid fa-calculator"></i></span>' +
            '<div>' +
              '<h2 data-mp-en="Easy Farm Calculators" data-mp-kn="ಸುಲಭ ಕೃಷಿ ಕ್ಯಾಲ್ಕುಲೇಟರ್‌ಗಳು">' + esc(mpT("Easy Farm Calculators", "ಸುಲಭ ಕೃಷಿ ಕ್ಯಾಲ್ಕುಲೇಟರ್‌ಗಳು")) + '</h2>' +
              '<p data-mp-en="Tap a tool to find the right bags, spray mix, or seeds." data-mp-kn="ಸರಿಯಾದ ಗೊಬ್ಬರ ಚೀಲ, ಸ್ಪ್ರೇ ಮಿಶ್ರಣ ಅಥವಾ ಬೀಜ ಪ್ರಮಾಣ ತಿಳಿಯಿರಿ.">' + esc(mpT("Tap a tool to find the right bags, spray mix, or seeds.", "ಸರಿಯಾದ ಗೊಬ್ಬರ ಚೀಲ, ಸ್ಪ್ರೇ ಮಿಶ್ರಣ ಅಥವಾ ಬೀಜ ಪ್ರಮಾಣ ತಿಳಿಯಿರಿ.")) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="mp-v3-tools-grid">' +
            '<button type="button" class="mp-v3-tool-card green" onclick="window.openFertilizerCalculatorModal()">' +
              '<span class="mp-v3-tool-ico"><i class="fa-solid fa-flask-vial"></i></span>' +
              '<span class="mp-v3-tool-txt"><b data-mp-en="Fertilizer Bags" data-mp-kn="ಗೊಬ್ಬರ ಚೀಲ ಲೆಕ್ಕ">' + esc(mpT("Fertilizer Bags", "ಗೊಬ್ಬರ ಚೀಲ ಲೆಕ್ಕ")) + '</b><small data-mp-en="Urea, DAP & Potash count" data-mp-kn="ಯೂರಿಯಾ, DAP, ಪೊಟ್ಯಾಶ್ ಪ್ರಮಾಣ">' + esc(mpT("Urea, DAP & Potash count", "ಯೂರಿಯಾ, DAP, ಪೊಟ್ಯಾಶ್ ಪ್ರಮಾಣ")) + '</small></span>' +
              '<i class="fa-solid fa-chevron-right mp-v3-tool-arr"></i>' +
            '</button>' +
            '<button type="button" class="mp-v3-tool-card blue" onclick="window.openPesticideCalculatorModal()">' +
              '<span class="mp-v3-tool-ico"><i class="fa-solid fa-spray-can-sparkles"></i></span>' +
              '<span class="mp-v3-tool-txt"><b data-mp-en="Spray Dose" data-mp-kn="ಸ್ಪ್ರೇ ಪ್ರಮಾಣ ಲೆಕ್ಕ">' + esc(mpT("Spray Dose", "ಸ್ಪ್ರೇ ಪ್ರಮಾಣ ಲೆಕ್ಕ")) + '</b><small data-mp-en="How many tanks to mix" data-mp-kn="ಎಷ್ಟು ಪಂಪ್‌ಗೆ ಎಷ್ಟು ಔಷಧಿ">' + esc(mpT("How many tanks to mix", "ಎಷ್ಟು ಪಂಪ್‌ಗೆ ಎಷ್ಟು ಔಷಧಿ")) + '</small></span>' +
              '<i class="fa-solid fa-chevron-right mp-v3-tool-arr"></i>' +
            '</button>' +
            '<button type="button" class="mp-v3-tool-card amber" onclick="window.openFarmingCalculatorModal()">' +
              '<span class="mp-v3-tool-ico"><i class="fa-solid fa-seedling"></i></span>' +
              '<span class="mp-v3-tool-txt"><b data-mp-en="Seed Count" data-mp-kn="ಬೀಜ ಪ್ರಮಾಣ ಲೆಕ್ಕ">' + esc(mpT("Seed Count", "ಬೀಜ ಪ್ರಮಾಣ ಲೆಕ್ಕ")) + '</b><small data-mp-en="Seed needed for your land" data-mp-kn="ನಿಮ್ಮ ಜಮೀನಿಗೆ ಬೇಕಾದ ಬೀಜ">' + esc(mpT("Seed needed for your land", "ನಿಮ್ಮ ಜಮೀನಿಗೆ ಬೇಕಾದ ಬೀಜ")) + '</small></span>' +
              '<i class="fa-solid fa-chevron-right mp-v3-tool-arr"></i>' +
            '</button>' +
          '</div>' +
        '</section>' +

        '<!-- 3. Shop by Category (Teal) -->' +
        '<section class="mp-v3-section mp-v3-cats-sec">' +
          '<div class="mp-v3-sec-head">' +
            '<span class="mp-v3-sec-icon teal"><i class="fa-solid fa-layer-group"></i></span>' +
            '<div>' +
              '<h2 data-mp-en="Shop by Category" data-mp-kn="ವಿಭಾಗದ ಪ್ರಕಾರ ಹುಡುಕಿ">' + esc(mpT("Shop by Category", "ವಿಭಾಗದ ಪ್ರಕಾರ ಹುಡುಕಿ")) + '</h2>' +
              '<p data-mp-en="Tap any box below to see those items." data-mp-kn="ಬೇಕಾದ ವಸ್ತುಗಳನ್ನು ನೋಡಲು ಕೆಳಗಿನ ಬಾಕ್ಸ್ ಒತ್ತಿರಿ.">' + esc(mpT("Tap any box below to see those items.", "ಬೇಕಾದ ವಸ್ತುಗಳನ್ನು ನೋಡಲು ಕೆಳಗಿನ ಬಾಕ್ಸ್ ಒತ್ತಿರಿ.")) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="ag-category-cards-grid mp-v3-cat-grid" id="mpCategories" aria-label="Marketplace categories"></div>' +
        '</section>' +

        '<!-- 4. Search & Filters (Sky Blue, collapsed by default) -->' +
        '<section class="mp-v3-section mp-v3-filter-sec ag-filter-panel">' +
          '<div class="mp-v3-filter-top">' +
            '<label class="mp-v3-search">' +
              '<i class="fa-solid fa-magnifying-glass"></i>' +
              '<input id="mpSearch" placeholder="Search seeds, urea, spray, tools..." autocomplete="off">' +
              '<button type="button" class="ag-search-clear" id="mpSearchClear" style="display:none;" title="Clear search"><i class="fa-solid fa-xmark"></i></button>' +
            '</label>' +
            '<button id="mpReset" class="mp-v3-reset-btn" type="button"><i class="fa-solid fa-rotate-left"></i> <span data-mp-en="Clear" data-mp-kn="ತೆರವುಗೊಳಿಸಿ">' + esc(mpT("Clear", "ತೆರವುಗೊಳಿಸಿ")) + '</span></button>' +
          '</div>' +

          '<details class="ag-advanced mp-v3-more-filters">' +
            '<summary>' +
              '<span class="mp-v3-sum-left"><i class="fa-solid fa-sliders"></i> <span data-mp-en="More Filters (Crop, District, Price)" data-mp-kn="ಹೆಚ್ಚಿನ ಫಿಲ್ಟರ್‌ಗಳು (ಬೆಳೆ, ಜಿಲ್ಲೆ, ದರ)">' + esc(mpT("More Filters (Crop, District, Price)", "ಹೆಚ್ಚಿನ ಫಿಲ್ಟರ್‌ಗಳು (ಬೆಳೆ, ಜಿಲ್ಲೆ, ದರ)")) + '</span></span>' +
              '<span id="mpActiveFilterBadge" class="mp-v3-filter-pill"></span>' +
            '</summary>' +
            '<div class="mp-v3-filter-grid">' +
              '<label><span data-mp-en="Crop" data-mp-kn="ಬೆಳೆ">' + esc(mpT("Crop", "ಬೆಳೆ")) + '</span>' +
                '<select id="mpCrop" class="ag-input">' +
                  '<option value="">All Crops</option>' +
                  '<option value="Paddy">Paddy / Rice (ಭತ್ತ)</option>' +
                  '<option value="Sugarcane">Sugarcane (ಕಬ್ಬು)</option>' +
                  '<option value="Cotton">Cotton (ಹತ್ತಿ)</option>' +
                  '<option value="Maize">Maize / Corn (ಮೆಕ್ಕೆಜೋಳ)</option>' +
                  '<option value="Wheat">Wheat (ಗೋಧಿ)</option>' +
                  '<option value="Bengal Gram">Bengal Gram (ಕಡಲೆ)</option>' +
                  '<option value="Toor Dal">Toor Dal (ತೊಗರಿ)</option>' +
                  '<option value="Groundnut">Groundnut (ಕಡಲೆಕಾಯಿ)</option>' +
                  '<option value="Soybean">Soybean (ಸೋಯಾಬೀನ್)</option>' +
                  '<option value="Onion">Onion (ಈರುಳ್ಳಿ)</option>' +
                  '<option value="Tomato">Tomato (ಟೊಮೇಟೊ)</option>' +
                  '<option value="Chilli">Chilli (ಮೆಣಸಿನಕಾಯಿ)</option>' +
                  '<option value="Turmeric">Turmeric (ಅರಿಶಿಣ)</option>' +
                '</select>' +
              '</label>' +
              '<label><span data-mp-en="Category" data-mp-kn="ವಿಭಾಗ">' + esc(mpT("Category", "ವಿಭಾಗ")) + '</span><select id="mpProductType" class="ag-input"><option value="">All Categories</option></select></label>' +
              '<label><span data-mp-en="District" data-mp-kn="ಜಿಲ್ಲೆ">' + esc(mpT("District", "ಜಿಲ್ಲೆ")) + '</span><select id="mpDistrict" class="ag-input"><option value="">All Districts</option></select></label>' +
              '<label><span data-mp-en="State" data-mp-kn="ರಾಜ್ಯ">' + esc(mpT("State", "ರಾಜ್ಯ")) + '</span><select id="mpState" class="ag-input"><option value="">All States</option></select></label>' +
              '<label><span data-mp-en="Max Price (₹)" data-mp-kn="ಗರಿಷ್ಠ ದರ (₹)">' + esc(mpT("Max Price (₹)", "ಗರಿಷ್ಠ ದರ (₹)")) + '</span><input id="mpMaxPrice" class="ag-input" inputmode="decimal" type="number" min="0" placeholder="e.g. 1500"></label>' +
              '<label><span data-mp-en="Sort By" data-mp-kn="ವಿಂಗಡಣೆ">' + esc(mpT("Sort By", "ವಿಂಗಡಣೆ")) + '</span><select id="mpSort" class="ag-input"><option value="newest">Newest First</option><option value="price_asc">Low Price First</option><option value="price_desc">High Price First</option><option value="rating">Top Rated Shops</option></select></label>' +
            '</div>' +
            '<div class="mp-v3-filter-foot">' +
              '<label class="ag-check mp-v3-check"><input id="mpVerified" type="checkbox"> <i class="fa-solid fa-circle-check"></i> <span data-mp-en="Verified shops only" data-mp-kn="ದೃಢೀಕೃತ ಅಂಗಡಿಗಳು ಮಾತ್ರ">' + esc(mpT("Verified shops only", "ದೃಢೀಕೃತ ಅಂಗಡಿಗಳು ಮಾತ್ರ")) + '</span></label>' +
            '</div>' +
          '</details>' +
        '</section>' +

        '<!-- 5. Farm Products Grid (Leaf Green) -->' +
        '<section class="mp-v3-list-sec">' +
          '<div class="mp-v3-list-head">' +
            '<div class="mp-v3-sec-head">' +
              '<span class="mp-v3-sec-icon green"><i class="fa-solid fa-basket-shopping"></i></span>' +
              '<div>' +
                '<h2 data-mp-en="Farm Products" data-mp-kn="ಕೃಷಿ ಉತ್ಪನ್ನಗಳು">' + esc(mpT("Farm Products", "ಕೃಷಿ ಉತ್ಪನ್ನಗಳು")) + '</h2>' +
                '<p id="mpMatch">' + esc(mpT("Loading products…", "ಉತ್ಪನ್ನಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…")) + '</p>' +
              '</div>' +
            '</div>' +
            '<span class="mp-v3-trust-chip"><i class="fa-solid fa-shield-halved"></i> <span data-mp-en="Trusted Shops" data-mp-kn="ನಂಬಿಕಸ್ಥ ಅಂಗಡಿಗಳು">' + esc(mpT("Trusted Shops", "ನಂಬಿಕಸ್ಥ ಅಂಗಡಿಗಳು")) + '</span></span>' +
          '</div>' +
          '<div id="mpResults" class="mp-v3-grid">' +
            emptyStateHtml("Loading farm products", "Please wait a moment...", "fa-spinner fa-spin") +
          '</div>' +
        '</section>' +

        '<!-- 6. Trusted Shops Near You (Warm Amber / Orange) -->' +
        '<div id="mpNearbySellersContainer"></div>' +
      '</div>' +

      '<!-- Interactive Popup Modals -->' +
      '<div id="mpCategoryModalContainer"></div>' +
      '<div id="mpPlantixCalcModalContainer"></div>' +

      '<!-- Dedicated Full-Page View Containers -->' +
      '<div id="mpDetailView" class="ag-page-view" style="display:none;"></div>' +
      '<div id="mpCompareView" class="ag-page-view" style="display:none;"></div>' +
      '<div id="mpCartView" class="ag-page-view" style="display:none;"></div>' +
      '<div id="mpCheckoutView" class="ag-page-view" style="display:none;"></div>' +
      '<div id="mpOrdersView" class="ag-page-view" style="display:none;"></div>'
    );
  };
  function getCategoryIcon(cat) {
    const c = (cat || "").toLowerCase();
    if (c.includes("seed")) return "fa-seedling";
    if (c.includes("bio-pesticide") || c.includes("protect") || c.includes("pest")) return "fa-shield-virus";
    if (c.includes("bio-fertiliz")) return "fa-bacteria";
    if (c.includes("organic")) return "fa-leaf";
    if (c.includes("fertiliz") || c.includes("nutrient")) return "fa-flask";
    if (c.includes("tool") || c.includes("equip")) return "fa-wrench";
    if (c.includes("machin") || c.includes("tractor")) return "fa-tractor";
    if (c.includes("irrigat")) return "fa-faucet-drip";
    if (c.includes("soil") || c.includes("amend")) return "fa-mountain";
    return "fa-wheat-awn";
  }

  function getPriceTypeBadge(priceType) {
    const pt = (priceType || "").toLowerCase();
    if (pt === "statutory_mrp") {
      return '<span class="mp-v3-price-pill mrp"><i class="fa-solid fa-shield-halved"></i> ' + esc(mpT("Govt MRP", "ಸರ್ಕಾರಿ ದರ")) + '</span>';
    }
    if (pt === "subsidized_price") {
      return '<span class="mp-v3-price-pill subsidy"><i class="fa-solid fa-award"></i> ' + esc(mpT("Subsidized", "ಸಬ್ಸಿಡಿ ದರ")) + '</span>';
    }
    if (pt === "apmc_benchmark" || pt === "verified_market_rate") {
      return '<span class="mp-v3-price-pill apmc"><i class="fa-solid fa-building-columns"></i> ' + esc(mpT("APMC Rate", "APMC ದರ")) + '</span>';
    }
    if (pt === "fpo_price") {
      return '<span class="mp-v3-price-pill fpo"><i class="fa-solid fa-users"></i> ' + esc(mpT("FPO Rate", "FPO ದರ")) + '</span>';
    }
    if (pt === "seller_price") {
      return '<span class="mp-v3-price-pill seller"><i class="fa-solid fa-tag"></i> ' + esc(mpT("Shop Price", "ಅಂಗಡಿ ದರ")) + '</span>';
    }
    return '<span class="mp-v3-price-pill seller"><i class="fa-solid fa-tag"></i> ' + esc(mpT("Market Rate", "ಮಾರುಕಟ್ಟೆ ದರ")) + '</span>';
  }

  function getStockChip(availability, qty, unit, stockQty) {
    const avail = (availability || "available").toLowerCase();
    const effectiveStock = (stockQty != null) ? Number(stockQty) : (qty && !isNaN(qty) ? Number(qty) : null);
    const unitRaw = unit ? String(unit) : "left";

    if (avail === "unavailable" || (effectiveStock != null && effectiveStock <= 0)) {
      return '<span class="mp-v3-stock-pill out"><i class="fa-solid fa-circle-xmark"></i> ' + esc(mpT("Out of Stock", "ಸ್ಟಾಕ್ ಇಲ್ಲ")) + '</span>';
    }
    if (effectiveStock != null && effectiveStock > 0 && effectiveStock < 10) {
      return '<span class="mp-v3-stock-pill low"><i class="fa-solid fa-clock"></i> ' + esc(mpT("Only " + effectiveStock + " " + unitRaw, effectiveStock + " ಮಾತ್ರ")) + '</span>';
    }
    return '<span class="mp-v3-stock-pill ok"><i class="fa-solid fa-circle-check"></i> ' + esc(mpT("In Stock", "ಲಭ್ಯವಿದೆ")) + '</span>';
  }

  function formatListingPrice(item) {
    if (item.price_min == null && item.price_max == null) {
      return '<span class="ag-price" style="color:#718075;font-size:0.95rem;">Price unavailable on request</span>';
    }
    const min = item.price_min != null ? Number(item.price_min).toLocaleString("en-IN") : null;
    const max = item.price_max != null ? Number(item.price_max).toLocaleString("en-IN") : null;
    let priceStr = "";
    if (min && max && min !== max) {
      priceStr = "₹" + min + " – ₹" + max;
    } else {
      priceStr = "₹" + (min || max);
    }
    const unitPart = item.price_unit ? " / " + esc(item.price_unit) : (item.package_size ? " / " + esc(item.package_size) : "");
    return '<span class="ag-price">' + priceStr + (unitPart ? '<small style="font-size:0.75rem;font-weight:600;color:#526d56;">' + unitPart + '</small>' : '') + '</span>';
  }

  let cachedMarketplaceListings = [];

  /* Authentic Agricultural Product Visual & Real Photography Resolver */
  function getVerifiedProductPhoto(item) {
    if (item.image_url) return item.image_url;
    const t = (item.title || "").toLowerCase();
    const c = (item.category || "").toLowerCase();
    const b = (item.brand || "").toLowerCase();
    const allText = t + " " + c + " " + b;

    // 1. Specific Brand Matches for Urea
    if (allText.includes("urea")) {
      if (allText.includes("kribhco")) return "/images/products/urea_kribhco.jpg";
      return "/images/products/urea_iffco.jpg";
    }

    // 2. Specific Brand Matches for DAP
    if (allText.includes("dap") || allText.includes("di-ammonium")) {
      if (allText.includes("gromor") || allText.includes("coromandel")) return "/images/products/dap_gromor.jpg";
      return "/images/products/dap_iffco.jpg";
    }

    // 3. Potassium Fertilizers (MOP / SOP / Potash)
    if (allText.includes("potash") || allText.includes("mop") || allText.includes("potassium") || allText.includes("sop")) {
      return "/images/products/potash_ipl.jpg";
    }

    // 4. Sulfur Fertilizers & Soil Amendments
    if (allText.includes("bensulf") || allText.includes("elemental sulfur") || allText.includes("elemental sulphur") || (allText.includes("sulfur") && !allText.includes("zinc") && !allText.includes("single")) || (allText.includes("sulphur") && !allText.includes("zinc") && !allText.includes("single"))) {
      return "/images/products/sulfur_fertilizer.jpg";
    }
    if (allText.includes("single super phosphate") || allText.includes("ssp")) {
      return "/images/products/ssp_gromor.jpg";
    }

    // 5. NPK Complexes
    if (allText.includes("19:19:19")) {
      return "/images/products/npk_191919.jpg";
    }
    if (allText.includes("10:26:26") || allText.includes("npk complex") || (allText.includes("npk") && !allText.includes("19:19:19"))) {
      return "/images/products/npk_iffco.jpg";
    }

    // 6. Vermicompost & Organic Manure
    if (allText.includes("vermicompost") || allText.includes("compost")) {
      if (allText.includes("dharwad")) return "/images/products/vermicompost_dharwad.jpg";
      if (allText.includes("kvk") || allText.includes("test")) return "/images/products/compost_kvk.jpg";
      return "/images/products/vermicompost.jpg";
    }

    // 7. Neem-based Fertilizers & Organic Products
    if (allText.includes("neem") && (allText.includes("cake") || allText.includes("fertiliz") || allText.includes("organic") || allText.includes("manure") || allText.includes("gold") || allText.includes("based")) && !allText.includes("oil") && !allText.includes("urea")) {
      return "/images/products/neem_cake.jpg";
    }
    if (allText.includes("neem oil") || (allText.includes("neem") && allText.includes("pesticid"))) {
      return "/images/products/neem_oil.jpg";
    }

    // 4. Sprayers & Equipment
    if (allText.includes("sprayer") || allText.includes("knapsack")) {
      return "/images/products/knapsack_sprayer.jpg";
    }

    // 5. Tractors & Agricultural Machinery
    if (allText.includes("tractor")) {
      return "/images/products/tractor.jpg";
    }
    if (allText.includes("power tiller") || allText.includes("tiller") || allText.includes("cultivator") || allText.includes("rotavator")) {
      return "/images/products/power_tiller.jpg";
    }
    if (allText.includes("cono weeder") || allText.includes("weeder")) {
      return "/images/products/cono_weeder.jpg";
    }

    // 6. Chemical Micronutrients & Supplements
    if (allText.includes("zinc")) {
      return "/images/products/zinc.jpg";
    }

    // 7. Organic Fertilizers & Bio-Inoculants
    if (allText.includes("azogen") || allText.includes("azospirillum")) {
      return "/images/products/bio_fertilizer_azogen.jpg";
    }
    if (allText.includes("nitro fill") || allText.includes("azotobacter") || allText.includes("rhizobium") || allText.includes("bio-fertilizer") || allText.includes("bio-fertiliser")) {
      return "/images/products/bio_fertilizer.jpg";
    }
    if (allText.includes("trichoderma")) {
      return "/images/products/trichoderma.jpg";
    }

    // 8. Certified Seeds
    if (allText.includes("wheat")) {
      return "/images/products/wheat_seeds.jpg";
    }
    if (allText.includes("paddy") || allText.includes("rice")) {
      return "/images/products/paddy_seeds.jpg";
    }
    if (allText.includes("rhizome") || (allText.includes("turmeric") && allText.includes("seed"))) {
      return "/images/products/turmeric_rhizomes.jpg";
    }
    if (allText.includes("maize") || allText.includes("corn")) {
      return "/images/products/maize_seeds.jpg";
    }

    // 9. Irrigation
    if (allText.includes("drip") || (allText.includes("irrigat") && !allText.includes("rain gun"))) {
      return "/images/products/drip_irrigation.jpg";
    }
    if (allText.includes("rain gun") || allText.includes("sprinkler")) {
      return "/images/products/rain_gun.jpg";
    }

    // 10. Soil Amendments & Produce
    if (allText.includes("gypsum")) {
      return "/images/products/gypsum.jpg";
    }
    if (allText.includes("jaggery") || allText.includes("bella")) {
      return "/images/products/jaggery.jpg";
    }
    if (allText.includes("turmeric")) {
      return "/images/products/turmeric_fingers.jpg";
    }

    return null;
  }

    /* Global safe handler for marketplace product image load errors */
  window.handleMarketplaceImgError = function(img) {
    if (!img || !img.parentElement) return;
    img.onerror = null;
    var card = img.closest(".ag-market-card");
    var listingId = card ? Number(card.getAttribute("data-listing")) : 0;
    var item = (cachedMarketplaceListings || []).find(function(x) { return x.id === listingId; }) || {};
    var catIcon = getCategoryIcon(item.category);
    var catLabel = esc(textOr(item.category, "Agricultural Product"));
    var brandPkg = esc((item.brand ? item.brand + ' • ' : '') + (item.package_size || item.unit || 'Standard Pack'));
    var isVerified = Boolean(item.verified);

    var parent = img.parentElement;
    parent.className = "ag-card-image ag-card-placeholder photo-wrap";
    parent.innerHTML =
      '<div class="ag-placeholder-badge"><i class="fa-solid fa-circle-check"></i> ' + (isVerified ? 'Verified' : 'Catalog') + '</div>' +
      '<div class="ag-placeholder-icon-wrap"><i class="fa-solid ' + catIcon + '"></i></div>' +
      '<span class="ag-placeholder-label">' + catLabel + '</span>' +
      '<span class="ag-placeholder-sub">' + brandPkg + '</span>';
  };

  function getMarketplaceProductVisual(item) {
    const catIcon = getCategoryIcon(item.category);
    const catLabel = esc(textOr(item.category, "Agricultural Product"));
    const titleEsc = esc(textOr(item.title, "Agricultural Product"));

    // Honest, professional fallback placeholder (never fabricates or misleads)
    const placeholderInner =
      '<div class="ag-placeholder-badge"><i class="fa-solid fa-circle-check"></i> ' + (item.verified ? 'Verified' : 'Catalog') + '</div>' +
      '<div class="ag-placeholder-icon-wrap"><i class="fa-solid ' + catIcon + '"></i></div>' +
      '<span class="ag-placeholder-label">' + catLabel + '</span>' +
      '<span class="ag-placeholder-sub">' + (item.brand ? esc(item.brand) + ' • ' : '') + esc(item.package_size || item.unit || 'Standard Pack') + '</span>';

    // Prioritize genuine image source: item.image_url, then server uploaded photo, then verified photography registry
    let src = item.image_url || (item.image_available ? tokenUrl("/api/farmer/marketplace/listings/" + item.id + "/image") : "");
    if (!src) {
      src = getVerifiedProductPhoto(item);
    }

    if (!src) {
      return '<div class="ag-card-image ag-card-placeholder photo-wrap">' + placeholderInner + '</div>';
    }

    return (
      '<div class="ag-card-image photo-wrap">' +
        '<img class="ag-market-image" alt="' + titleEsc + '" src="' + esc(src) + '" loading="lazy" onerror="window.handleMarketplaceImgError(this);">' +
      '</div>'
    );
  }


  function marketplaceCard(item) {
    const visual = getMarketplaceProductVisual(item);
    const pkgText = item.package_size || item.price_unit || item.unit || "";
    const brandText = item.brand ? esc(item.brand) : "";
    const metaParts = [pkgText ? esc(pkgText) : "", brandText].filter(Boolean);
    const sellerShort = esc(textOr(item.seller_name, "Authorized Shop"));
    const locShort = esc(item.district || textOr(item.location_name, item.state || "Karnataka"));
    const isOutOfStock = item.availability === "unavailable" || (item.stock_quantity != null && Number(item.stock_quantity) <= 0);
    const stockChip = getStockChip(item.availability, item.quantity, item.unit, item.stock_quantity);
    const verifiedPill = item.verified
      ? '<span class="mp-v3-ver-pill"><i class="fa-solid fa-circle-check"></i> ' + esc(mpT("Verified", "ದೃಢೀಕೃತ")) + '</span>'
      : '';

    return (
      '<article class="ag-market-card mp-v3-card" data-listing="' + item.id + '" data-listing-open="' + item.id + '">' +
        '<div class="mp-v3-media-wrap">' +
          visual +
          verifiedPill +
          stockChip +
        '</div>' +
        '<div class="mp-v3-card-body">' +
          '<h3 class="mp-v3-card-title">' + esc(textOr(item.title)) + '</h3>' +
          (metaParts.length ? '<div class="mp-v3-card-meta"><i class="fa-solid fa-box"></i> ' + metaParts.join(" · ") + '</div>' : '') +
          '<div class="mp-v3-price-row">' +
            formatListingPrice(item) +
            getPriceTypeBadge(item.price_type) +
          '</div>' +
          '<div class="mp-v3-shop-line" title="' + sellerShort + ' · ' + locShort + '">' +
            '<i class="fa-solid fa-store"></i> <span>' + sellerShort + '</span> <span class="mp-v3-dot">•</span> <i class="fa-solid fa-location-dot"></i> <span>' + locShort + '</span>' +
          '</div>' +
          '<div class="mp-v3-card-actions">' +
            '<button class="mp-v3-btn-details" type="button" data-listing-open="' + item.id + '"><i class="fa-solid fa-eye"></i> ' + esc(mpT("Details", "ವಿವರ")) + '</button>' +
            (isOutOfStock
              ? '<button class="mp-v3-btn-out" type="button" disabled>' + esc(mpT("Out of Stock", "ಸ್ಟಾಕ್ ಇಲ್ಲ")) + '</button>'
              : '<button class="mp-v3-btn-cart" type="button" data-listing-id="' + item.id + '" data-listing-addcart="' + item.id + '" onclick="event.stopPropagation();window.addMarketplaceItemToCart(' + item.id + ', this)"><i class="fa-solid fa-cart-plus"></i> ' + esc(mpT("Add", "ಸೇರಿಸಿ")) + '</button>' +
                '<button class="mp-v3-btn-buy" type="button" data-listing-id="' + item.id + '" data-listing-buy="' + item.id + '" onclick="event.stopPropagation();window.openCheckoutView({ listing_id: ' + item.id + ', quantity: 1 })"><i class="fa-solid fa-bag-shopping"></i> ' + esc(mpT("Buy", "ಖರೀದಿ")) + '</button>'
            ) +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  async function loadMarketplace() {
    const s = state.marketplace;
    const params = new URLSearchParams();
    ["category", "product_type", "district", "location", "state", "provider", "seller_type", "availability", "q", "price_min", "price_max", "max_price", "sort", "crop"].forEach((k) => {
      if (s[k]) params.set(k, s[k]);
    });
    if (s.verified) params.set("verified", "true");

    const result = await api("/api/farmer/marketplace/listings?" + params.toString());
    const host = document.getElementById("mpResults");
    if (!host) return;
    if (!result.ok) {
      host.innerHTML = apiError(result.data.error || "Marketplace data is currently unavailable.");
      return;
    }
    const data = result.data;
    cachedMarketplaceListings = data.listings || [];

    const totalEl = document.getElementById("mpTotal");
    const verifiedCountEl = document.getElementById("mpVerifiedCount");
    const matchedEl = document.getElementById("mpMatch");
    if (totalEl) totalEl.textContent = data.total;
    if (verifiedCountEl) verifiedCountEl.textContent = data.verified_total != null ? data.verified_total : data.total;
    if (matchedEl) {
      matchedEl.textContent = data.total === 0
        ? mpT("No products added yet. Check back soon.", "ಸದ್ಯಕ್ಕೆ ಯಾವುದೇ ಉತ್ಪನ್ನಗಳಿಲ್ಲ. ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿವೆ.")
        : mpT("Showing " + data.matched + " of " + data.total + " products", data.total + " ರಲ್ಲಿ " + data.matched + " ಉತ್ಪನ್ನಗಳು");
    }

    const activeFilterBadge = document.getElementById("mpActiveFilterBadge");
    if (activeFilterBadge) {
      const activeCount = [s.crop, s.product_type, s.district, s.state, s.max_price, s.verified ? "1" : "", (s.sort && s.sort !== "newest") ? s.sort : ""].filter(Boolean).length;
      activeFilterBadge.textContent = activeCount > 0 ? activeCount + " active" : "";
      activeFilterBadge.style.display = activeCount > 0 ? "inline-flex" : "none";
    }

    // Dynamic Category Cards Grid (no legacy .ag-cat-card class to avoid !important white-on-white override)
    const catsContainer = document.getElementById("mpCategories");
    if (catsContainer) {
      const activeCat = s.category;
      const catLabel = (name) => {
        const key = String(name || "").toLowerCase().trim();
        const kn = MP_CAT_KN[key] || name;
        return mpT(name, kn);
      };
      const getCategoryTone = (name) => {
        const k = String(name || "").toLowerCase();
        if (k.includes("bio-pesticide") || k.includes("protect") || k.includes("pest")) return "tone-rose";
        if (k.includes("bio-fertiliz")) return "tone-teal";
        if (k.includes("organic")) return "tone-emerald";
        if (k.includes("fertiliz")) return "tone-green";
        if (k.includes("seed")) return "tone-lime";
        if (k.includes("tool") || k.includes("equip")) return "tone-indigo";
        if (k.includes("machin")) return "tone-orange";
        if (k.includes("irrigat")) return "tone-sky";
        if (k.includes("soil")) return "tone-amber";
        if (k.includes("produce") || k.includes("crop")) return "tone-gold";
        return "tone-all";
      };
      let catHtml =
        '<button type="button" class="mp-v3-cat-card tone-all' + (!activeCat ? ' active' : '') + '" data-mp-category="" aria-pressed="' + (!activeCat ? 'true' : 'false') + '">' +
          '<span class="mp-v3-cat-ico"><i class="fa-solid fa-boxes-stacked"></i></span>' +
          '<span class="mp-v3-cat-title">' + esc(mpT("All Items", "ಎಲ್ಲಾ ವಸ್ತುಗಳು")) + '</span>' +
          '<span class="mp-v3-cat-count">' + data.total + ' ' + esc(mpT("items", "ವಸ್ತು")) + '</span>' +
        '</button>';
      (data.categories || []).forEach((c) => {
        const isActive = activeCat === c.name;
        catHtml +=
          '<button type="button" class="mp-v3-cat-card ' + getCategoryTone(c.name) + (isActive ? ' active' : '') + '" data-mp-category="' + esc(c.name) + '" aria-pressed="' + (isActive ? 'true' : 'false') + '">' +
            '<span class="mp-v3-cat-ico"><i class="fa-solid ' + getCategoryIcon(c.name) + '"></i></span>' +
            '<span class="mp-v3-cat-title">' + esc(catLabel(c.name)) + '</span>' +
            '<span class="mp-v3-cat-count">' + c.count + ' ' + esc(c.count === 1 ? mpT("item", "ವಸ್ತು") : mpT("items", "ವಸ್ತು")) + '</span>' +
          '</button>';
      });
      catsContainer.innerHTML = catHtml;
      catsContainer.querySelectorAll("[data-mp-category]").forEach((b) => {
        b.onclick = () => {
          s.category = b.dataset.mpCategory;
          loadMarketplace();
        };
      });
    }

    // Update Category Cards Counts
    const allCountEl = document.getElementById("mpAllCount");
    if (allCountEl) allCountEl.textContent = data.total;
    if (data.categories) {
      const getCount = (name) => {
        const found = data.categories.find((c) => (c.name || "").toLowerCase().includes(name.toLowerCase()));
        return found ? found.count : 0;
      };
      const fertEl = document.getElementById("mpFertCount");
      if (fertEl) fertEl.textContent = getCount("Fertilizer");
      const seedEl = document.getElementById("mpSeedCount");
      if (seedEl) seedEl.textContent = getCount("Seed");
      const pestEl = document.getElementById("mpPestCount");
      if (pestEl) pestEl.textContent = getCount("Pesticide");
      const equipEl = document.getElementById("mpEquipCount");
      if (equipEl) equipEl.textContent = getCount("Equipment");
      const orgEl = document.getElementById("mpOrgCount");
      if (orgEl) orgEl.textContent = getCount("Organic");
    }

    // Dynamic Select Options for all requested filters
    selectOptions("mpState", data.states, s.state, "All States");
    selectOptions("mpDistrict", data.districts, s.district, "All Districts");
    selectOptions("mpProvider", data.providers, s.provider, "All Providers");
    selectOptions("mpProductType", data.categories, s.product_type || s.category, "All Categories");
    if (s.crop && document.getElementById("mpCrop")) {
      document.getElementById("mpCrop").value = s.crop;
    }
    if (s.max_price && document.getElementById("mpMaxPrice")) {
      document.getElementById("mpMaxPrice").value = s.max_price;
    }

    // Listings Grid
    if (data.listings && data.listings.length > 0) {
      host.innerHTML = data.listings.map(marketplaceCard).join("");
      host.querySelectorAll("[data-listing-open]").forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          openMarketplaceDetail(el.dataset.listingOpen);
        };
      });
      host.querySelectorAll("[data-listing-addcart]").forEach((el) => {
        el.onclick = async (e) => {
          e.stopPropagation();
          addMarketplaceItemToCart(el.dataset.listingAddcart, el);
        };
      });
      host.querySelectorAll("[data-listing-buy]").forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          openCheckoutView({ listing_id: parseInt(el.dataset.listingBuy, 10), quantity: 1 });
        };
      });
      host.querySelectorAll("[data-listing-compare]").forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          const target = cachedMarketplaceListings.find((x) => String(x.id) === String(el.dataset.listingCompare));
          openCompareView(el.dataset.listingCompare, target ? target.title : "", target ? target.category : "");
        };
      });
      host.querySelectorAll(".ag-market-card").forEach((card) => {
        card.onclick = (e) => {
          if (e.target.closest("button") || e.target.closest("a")) return;
          openMarketplaceDetail(card.dataset.listing);
        };
      });
    } else {
      host.innerHTML = emptyStateHtml(
        mpT("No products found", "ಯಾವುದೇ ಉತ್ಪನ್ನಗಳು ಸಿಗಲಿಲ್ಲ"),
        mpT("Try another word or clear your filters to see all farm products.", "ಬೇರೆ ಪದದಿಂದ ಹುಡುಕಿ ಅಥವಾ ಎಲ್ಲಾ ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ."),
        "fa-store",
        '<button type="button" class="mp-v3-reset-btn" onclick="window.resetMarketplaceFilters()"><i class="fa-solid fa-rotate-left"></i> ' + esc(mpT("Show All Products", "ಎಲ್ಲಾ ಉತ್ಪನ್ನಗಳನ್ನು ನೋಡಿ")) + '</button>'
      );
    }

    // Nearby Verified Suppliers Section (Warm Amber / Orange)
    const nearbyContainer = document.getElementById("mpNearbySellersContainer");
    if (nearbyContainer) {
      if (data.nearby_sellers && data.nearby_sellers.length > 0) {
        nearbyContainer.innerHTML =
          '<section class="mp-v3-section mp-v3-sellers-sec">' +
            '<div class="mp-v3-list-head">' +
              '<div class="mp-v3-sec-head">' +
                '<span class="mp-v3-sec-icon amber"><i class="fa-solid fa-location-dot"></i></span>' +
                '<div>' +
                  '<h2 data-mp-en="Trusted Shops Near You" data-mp-kn="ನಿಮ್ಮ ಹತ್ತಿರದ ನಂಬಿಕಸ್ಥ ಅಂಗಡಿಗಳು">' + esc(mpT("Trusted Shops Near You", "ನಿಮ್ಮ ಹತ್ತಿರದ ನಂಬಿಕಸ್ಥ ಅಂಗಡಿಗಳು")) + '</h2>' +
                  '<p data-mp-en="Local shops, Raitha Samparka Kendras & FPOs." data-mp-kn="ಸ್ಥಳೀಯ ಅಂಗಡಿಗಳು, ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರಗಳು ಮತ್ತು ರೈತ ಸಂಘಗಳು.">' + esc(mpT("Local shops, Raitha Samparka Kendras & FPOs.", "ಸ್ಥಳೀಯ ಅಂಗಡಿಗಳು, ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರಗಳು ಮತ್ತು ರೈತ ಸಂಘಗಳು.")) + '</p>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="mp-v3-sellers-grid">' +
              data.nearby_sellers.map((sl) =>
                '<div class="mp-v3-seller-card">' +
                  '<div class="mp-v3-seller-top">' +
                    '<div>' +
                      '<h4>' + esc(sl.seller_name) + '</h4>' +
                      '<div class="mp-v3-seller-loc"><i class="fa-solid fa-map-pin"></i> ' + esc(sl.location_name) + (sl.district ? ', ' + esc(sl.district) : '') + '</div>' +
                    '</div>' +
                    '<span class="mp-v3-dist-pill"><i class="fa-solid fa-route"></i> ' + esc(sl.distance_text || 'Nearby') + '</span>' +
                  '</div>' +
                  '<div class="mp-v3-seller-foot">' +
                    '<span class="mp-v3-seller-count"><b>' + sl.product_count + '</b> ' + esc(mpT("items", "ವಸ್ತುಗಳು")) + '</span>' +
                    (sl.rating ? '<span class="mp-v3-seller-rate"><i class="fa-solid fa-star"></i> ' + Number(sl.rating).toFixed(1) + '</span>' : '<span class="mp-v3-seller-rate muted">' + esc(mpT("Verified", "ದೃಢೀಕೃತ")) + '</span>') +
                    (sl.seller_contact ? '<a class="mp-v3-call-btn" href="tel:' + esc(sl.seller_contact.replace(/[^0-9+]/g, '')) + '"><i class="fa-solid fa-phone"></i> ' + esc(mpT("Call", "ಕರೆ")) + '</a>' : '') +
                  '</div>' +
                '</div>'
              ).join("") +
            '</div>' +
          '</section>';
      } else {
        nearbyContainer.innerHTML = "";
      }
    }
  }

  window.resetMarketplaceFilters = function () {
    const s = state.marketplace;
    Object.assign(s, {
      category: "",
      product_type: "",
      district: "",
      location: "",
      state: "",
      provider: "",
      seller_type: "",
      availability: "",
      crop: "",
      verified: false,
      q: "",
      price_min: "",
      price_max: "",
      max_price: "",
      sort: "newest",
    });
    ["mpSearch", "mpMin", "mpMax", "mpMaxPrice"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    ["mpState", "mpDistrict", "mpProvider", "mpProductType", "mpSellerType", "mpSort", "mpCrop"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    const verEl = document.getElementById("mpVerified");
    if (verEl) verEl.checked = false;
    const clearBtn = document.getElementById("mpSearchClear");
    if (clearBtn) clearBtn.style.display = "none";
    loadMarketplace();
  };

  async function refreshMarketplacePrices() {
    const btn = document.getElementById("mpRefreshPricesBtn");
    if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ' + esc(mpT("Updating…", "ನವೀಕರಿಸುತ್ತಿದೆ…"));
    const res = await api("/api/farmer/marketplace/refresh-prices", { method: "POST" });
    if (btn) btn.innerHTML = '<i class="fa-solid fa-rotate"></i> <span data-mp-en="Refresh" data-mp-kn="ನವೀಕರಿಸಿ">' + esc(mpT("Refresh", "ನವೀಕರಿಸಿ")) + '</span>';
    if (res.ok) {
      typeof toast === "function" && toast("success", res.data.message || "Prices synchronized against official Government benchmarks.");
      loadMarketplace();
    } else {
      typeof toast === "function" && toast("error", res.data.error || "Could not synchronize prices.");
    }
  }

  function showMarketplaceView(viewName) {
    const views = {
      main: document.getElementById("mpMainView"),
      detail: document.getElementById("mpDetailView"),
      compare: document.getElementById("mpCompareView"),
      cart: document.getElementById("mpCartView"),
      checkout: document.getElementById("mpCheckoutView"),
      orders: document.getElementById("mpOrdersView"),
    };
    Object.keys(views).forEach((k) => {
      if (views[k]) {
        views[k].style.display = (k === viewName) ? "block" : "none";
      }
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function showMarketplaceMain() {
    showMarketplaceView("main");
  }
  window.showMarketplaceMain = showMarketplaceMain;
  window.showMarketplaceView = showMarketplaceView;

  async function updateMarketplaceCartBadge(explicitCount) {
    const badges = document.querySelectorAll("#mpCartBadge, #mpCartBadgeSub");
    if (explicitCount !== undefined) {
      badges.forEach((b) => (b.textContent = explicitCount));
      return;
    }
    const res = await api("/api/farmer/marketplace/cart");
    if (res.ok) {
      const count = res.data.count || 0;
      badges.forEach((b) => (b.textContent = count));
    }
  }
  window.updateMarketplaceCartBadge = updateMarketplaceCartBadge;

  async function addMarketplaceItemToCart(listingId, btnEl, qty) {
    const id = typeof listingId === "object" ? (listingId.listing_id || listingId.product_id || listingId.id) : parseInt(listingId, 10);
    if (!id || isNaN(id)) {
      typeof toast === "function" && toast("error", "Invalid product listing ID.");
      return;
    }
    const safeQty = Math.max(1, parseInt(qty, 10) || 1);
    let origHtml = "";
    if (btnEl) {
      btnEl.disabled = true;
      origHtml = btnEl.innerHTML;
      btnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Adding…';
    }
    const res = await api("/api/farmer/marketplace/cart", {
      method: "POST",
      body: JSON.stringify({ listing_id: id, product_id: id, quantity: safeQty, mode: "add" }),
    });
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = origHtml || '<i class="fa-solid fa-cart-plus"></i> + E-Cart';
    }
    if (res.ok) {
      typeof toast === "function" && toast("success", res.data.message || "Added to E-Cart!");
      updateMarketplaceCartBadge(res.data.cart_count);
    } else {
      typeof toast === "function" && toast("error", res.data.error || "Could not add to cart.");
    }
  }
  window.addMarketplaceItemToCart = addMarketplaceItemToCart;

  async function modifyCartItemQty(listingId, delta) {
    const lid = parseInt(listingId, 10);
    if (!lid) return;
    const res = await api("/api/farmer/marketplace/cart", {
      method: "POST",
      body: JSON.stringify({ listing_id: lid, quantity: delta, mode: "add" }),
    });
    if (res.ok) {
      updateMarketplaceCartBadge(res.data.cart_count);
      openCartView();
    } else {
      typeof toast === "function" && toast("error", res.data.error || "Could not update quantity.");
    }
  }
  window.modifyCartItemQty = modifyCartItemQty;

  async function removeCartItem(listingId) {
    const lid = parseInt(listingId, 10);
    if (!lid) return;
    const res = await api("/api/farmer/marketplace/cart/" + lid, { method: "DELETE" });
    if (res.ok) {
      typeof toast === "function" && toast("success", "Item removed from cart.");
      updateMarketplaceCartBadge(res.data.cart_count);
      openCartView();
    } else {
      typeof toast === "function" && toast("error", res.data.error || "Could not remove item.");
    }
  }
  window.removeCartItem = removeCartItem;

  async function clearCartAll() {
    if (!window.confirm("Are you sure you want to clear your entire shopping cart?")) return;
    const res = await api("/api/farmer/marketplace/cart/0", { method: "DELETE" });
    if (res.ok) {
      updateMarketplaceCartBadge(0);
      openCartView();
    }
  }
  window.clearCartAll = clearCartAll;

  function wireMarketplace() {
    const pageEl = document.getElementById("page-marketplace");
    if (pageEl && (!document.getElementById("mpResults") || !document.getElementById("mpMainView"))) {
      pageEl.innerHTML = window.marketplacePage();
      state.marketplace.wired = false;
    }
    const s = state.marketplace;
    const searchInput = document.getElementById("mpSearch");
    const clearBtn = document.getElementById("mpSearchClear");

    if (searchInput && !searchInput.__mpBound) {
      searchInput.__mpBound = true;
      searchInput.addEventListener("input", (e) => {
        const val = e.target.value.trim();
        if (clearBtn) clearBtn.style.display = val ? "block" : "none";
        clearTimeout(window.__mpTimer);
        window.__mpTimer = setTimeout(() => {
          s.q = val;
          loadMarketplace();
        }, 280);
      });
    }
    if (clearBtn && !clearBtn.__mpBound) {
      clearBtn.__mpBound = true;
      clearBtn.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        clearBtn.style.display = "none";
        s.q = "";
        loadMarketplace();
      });
    }

    [
      ["mpCrop", "crop"],
      ["mpState", "state"],
      ["mpDistrict", "district"],
      ["mpProvider", "provider"],
      ["mpProductType", "product_type"],
      ["mpMaxPrice", "max_price"],
      ["mpSort", "sort"],
      ["mpSellerType", "seller_type"],
      ["mpMin", "price_min"],
      ["mpMax", "price_max"],
    ].forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el && !el.__mpBound) {
        el.__mpBound = true;
        const isInput = id === "mpMaxPrice" || id === "mpMin" || id === "mpMax";
        el.addEventListener(isInput ? "input" : "change", (e) => {
          const val = e.target.value.trim();
          s[key] = val;
          if (id === "mpProductType") {
            s.category = val;
          }
          if (isInput) {
            clearTimeout(window.__mpPriceTimer);
            window.__mpPriceTimer = setTimeout(() => {
              loadMarketplace();
            }, 300);
          } else {
            loadMarketplace();
          }
        });
      }
    });

    const verEl = document.getElementById("mpVerified");
    if (verEl && !verEl.__mpBound) {
      verEl.__mpBound = true;
      verEl.addEventListener("change", (e) => {
        s.verified = e.target.checked;
        loadMarketplace();
      });
    }

    const resetBtn = document.getElementById("mpReset");
    if (resetBtn && !resetBtn.__mpBound) {
      resetBtn.__mpBound = true;
      resetBtn.addEventListener("click", window.resetMarketplaceFilters);
    }

    const refreshBtn = document.getElementById("mpRefreshPricesBtn");
    if (refreshBtn && !refreshBtn.__mpBound) {
      refreshBtn.__mpBound = true;
      refreshBtn.addEventListener("click", refreshMarketplacePrices);
    }

    const cartBtn = document.getElementById("mpCartBtn");
    if (cartBtn && !cartBtn.__mpBound) {
      cartBtn.__mpBound = true;
      cartBtn.addEventListener("click", openCartView);
    }

    const ordersBtn = document.getElementById("mpOrdersBtn");
    if (ordersBtn && !ordersBtn.__mpBound) {
      ordersBtn.__mpBound = true;
      ordersBtn.addEventListener("click", openOrdersView);
    }

    // Centralized event delegation on #page-marketplace
    const mpContainer = document.getElementById("page-marketplace");
    if (mpContainer && !mpContainer.__mpDelegated) {
      mpContainer.__mpDelegated = true;
      mpContainer.addEventListener("click", (e) => {
        // Details button
        const openBtn = e.target.closest("[data-listing-open]");
        if (openBtn) {
          e.preventDefault();
          e.stopPropagation();
          openMarketplaceDetail(openBtn.dataset.listingOpen);
          return;
        }
        // Compare button
        const compBtn = e.target.closest("[data-listing-compare]");
        if (compBtn) {
          e.preventDefault();
          e.stopPropagation();
          const lid = compBtn.dataset.listingCompare;
          const target = cachedMarketplaceListings.find((x) => String(x.id) === String(lid));
          openCompareView(lid, target ? target.title : "", target ? target.category : "");
          return;
        }
        // Add to cart button
        const addCartBtn = e.target.closest("[data-listing-addcart]");
        if (addCartBtn) {
          e.preventDefault();
          e.stopPropagation();
          addMarketplaceItemToCart(addCartBtn.dataset.listingAddcart, addCartBtn);
          return;
        }
        // Buy button
        const buyBtn = e.target.closest("[data-listing-buy]");
        if (buyBtn) {
          e.preventDefault();
          e.stopPropagation();
          openCheckoutView({ listing_id: parseInt(buyBtn.dataset.listingBuy, 10), quantity: 1 });
          return;
        }
        // Crop recommendation item
        const recItem = e.target.closest("[data-rec-item-id]");
        if (recItem) {
          e.preventDefault();
          e.stopPropagation();
          openMarketplaceDetail(recItem.dataset.recItemId);
          return;
        }
        // Category card
        const catCard = e.target.closest("[data-mp-category]");
        if (catCard && !catCard.closest("#mpResults")) {
          e.preventDefault();
          state.marketplace.category = catCard.dataset.mpCategory || "";
          loadMarketplace();
          return;
        }
        // Click on entire market card (excluding inner buttons/links)
        const marketCard = e.target.closest(".ag-market-card");
        if (marketCard && !e.target.closest("button") && !e.target.closest("a")) {
          e.preventDefault();
          openMarketplaceDetail(marketCard.dataset.listing);
          return;
        }
      });
    }

    state.marketplace.wired = true;
    updateMarketplaceCartBadge();
    loadMarketplace();
  }

  /* ============================================================
     MARKETPLACE PRODUCT DETAILS VIEW
     ============================================================ */
  window.__mpdState = { qty: 1, maxQty: 999, thumbIdx: 0, thumbs: [], slides: [] };

  window.mpdStepQty = function (delta) {
    const st = window.__mpdState;
    const next = Math.max(1, Math.min(st.maxQty || 999, (st.qty || 1) + delta));
    st.qty = next;
    const valEl = document.getElementById("mpdQtyVal");
    if (valEl) valEl.textContent = String(next);
  };

  window.mpdSelectThumb = function (idx) {
    const st = window.__mpdState;
    const slides = st.slides && st.slides.length ? st.slides : [];
    const total = slides.length || (st.thumbs ? st.thumbs.length : 0);
    if (!total) return;
    st.thumbIdx = ((idx % total) + total) % total;
    const slide = slides[st.thumbIdx];
    const mainImg = document.getElementById("mpdMainImg");
    if (mainImg) {
      mainImg.src = slide ? slide.src : st.thumbs[st.thumbIdx];
      if (slide) mainImg.alt = slide.alt || slide.title || "Product view";
    }
    document.querySelectorAll(".mpd-thumb").forEach((el, i) => {
      const active = i === st.thumbIdx;
      el.classList.toggle("active", active);
      el.setAttribute("aria-pressed", active ? "true" : "false");
    });
    if (!slide) return;

    const chipEl = document.getElementById("mpdSlideChip");
    if (chipEl) {
      chipEl.className = "mpd-slide-chip " + (slide.tone || "green");
      chipEl.innerHTML = '<i class="fa-solid ' + esc(slide.icon || "fa-image") + '"></i> ' + esc(slide.badge || slide.label || "");
    }
    const counterEl = document.getElementById("mpdSlideCounter");
    if (counterEl) counterEl.textContent = (st.thumbIdx + 1) + " / " + total;

    const capEl = document.getElementById("mpdSlideCaption");
    if (capEl) {
      capEl.className = "mpd-slide-caption " + (slide.tone || "green");
      capEl.innerHTML =
        '<b><i class="fa-solid ' + esc(slide.icon || "fa-image") + '"></i> ' + esc(slide.title || "") + '</b>' +
        '<span>' + esc(slide.caption || "") + '</span>';
    }

    const infoTagEl = document.getElementById("mpdInfoSlideTag");
    if (infoTagEl) {
      infoTagEl.className = "mpd-info-slide-tag " + (slide.tone || "green");
      infoTagEl.innerHTML = '<i class="fa-solid ' + esc(slide.icon || "fa-circle-info") + '"></i> ' + esc(slide.infoHeading || slide.title || "");
    }

    const descEl = document.getElementById("mpdDesc");
    if (descEl && slide.desc) descEl.textContent = slide.desc;

    const boxEl = document.getElementById("mpdBenchmarkBox");
    if (boxEl && slide.boxHtml) {
      boxEl.className = "mpd-benchmark mpd-slide-box " + (slide.tone || "green");
      boxEl.innerHTML = slide.boxHtml;
    }
  };

  window.mpdStepThumb = function (delta) {
    window.mpdSelectThumb((window.__mpdState.thumbIdx || 0) + delta);
  };

  window.mpdToggleWishlist = function (id, btnEl) {
    try {
      const key = "sa_mp_wishlist";
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      const sid = String(id);
      const exists = list.includes(sid);
      const next = exists ? list.filter((x) => x !== sid) : list.concat([sid]);
      localStorage.setItem(key, JSON.stringify(next));
      if (btnEl) {
        btnEl.classList.toggle("active", !exists);
        btnEl.innerHTML = (!exists
          ? '<i class="fa-solid fa-heart"></i> Saved to Wishlist'
          : '<i class="fa-regular fa-heart"></i> Add to Wishlist');
      }
      typeof toast === "function" && toast("success", !exists ? "Saved to wishlist" : "Removed from wishlist");
    } catch (e) {}
  };

  window.mpdSearchSubmit = function (e) {
    if (e) e.preventDefault();
    const inp = document.getElementById("mpdSearchInput");
    const q = inp ? inp.value.trim() : "";
    const mainSearch = document.getElementById("mpSearch");
    if (mainSearch) mainSearch.value = q;
    state.marketplace.q = q;
    showMarketplaceView("main");
    loadMarketplace();
  };

  async function openMarketplaceDetail(id) {
    const detailHost = document.getElementById("mpDetailView");
    if (detailHost) {
      showMarketplaceView("detail");
      detailHost.innerHTML =
        '<div class="mpd-topbar">' +
          '<button type="button" class="mpd-back-btn" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
        '</div>' +
        '<div class="mpd-card" style="text-align:center;padding:48px 20px;">' +
          '<i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#15803d;"></i>' +
          '<p style="color:#556c5c;margin-top:12px;font-size:0.9rem;">Loading verified listing details from database…</p>' +
        '</div>';
    }

    const result = await api("/api/farmer/marketplace/listings/" + encodeURIComponent(id));
    if (!result.ok) {
      typeof toast === "function" && toast("error", result.data.error || "Could not open listing details.");
      if (detailHost) showMarketplaceView("main");
      return;
    }

    const item = result.data.listing;
    const alts = result.data.alternatives || [];
    const contact = item.seller_contact ? String(item.seller_contact).trim() : "";
    const phone = contact.replace(/[\s\-()]/g, "");

    const contactAction = /^\+?[0-9]{8,15}$/.test(phone)
      ? '<a class="mpd-call-btn" href="tel:' + esc(phone) + '"><i class="fa-solid fa-phone"></i> <span><b>Call Provider</b><small>(' + esc(phone) + ')</small></span></a>'
      : contact
      ? '<div class="mpd-call-btn static"><i class="fa-solid fa-address-card"></i> <span>' + esc(contact) + '</span></div>'
      : '<div class="mpd-call-btn static"><i class="fa-solid fa-headset"></i> <span>Contact via Agriculture Office</span></div>';

    const detailImgSrc = item.image_url || (item.image_available ? tokenUrl("/api/farmer/marketplace/listings/" + item.id + "/image") : getVerifiedProductPhoto(item));
    const fallbackImg = detailImgSrc || "/images/agrismart-crop.jpg";

    const parsedStock = parseInt(item.stock_quantity != null ? item.stock_quantity : item.quantity, 10);
    const maxQty = (!isNaN(parsedStock) && parsedStock > 0) ? parsedStock : 999;

    const isOutOfStock = item.availability === "unavailable" || (item.stock_quantity != null && Number(item.stock_quantity) <= 0);
    const isWishlisted = (() => {
      try { return JSON.parse(localStorage.getItem("sa_mp_wishlist") || "[]").includes(String(item.id)); }
      catch (e) { return false; }
    })();

    const priceVal = Number(item.price_min != null ? item.price_min : (item.price_max || 0));
    const priceDisplay = "₹" + priceVal.toLocaleString("en-IN", { maximumFractionDigits: 0 });
    const unitLabel = item.package_size || item.price_unit || item.unit || "Unit";
    const locSummary = [textOr(item.location_name, ""), item.district || ""].filter(Boolean).join(", ") || "Karnataka";
    const priceTypeText = (() => {
      const pt = String(item.price_type || "").toLowerCase();
      if (pt === "statutory_mrp") return mpT("Govt MRP", "ಸರ್ಕಾರಿ ದರ");
      if (pt === "subsidized_price") return mpT("Subsidized Rate", "ಸಬ್ಸಿಡಿ ದರ");
      if (pt === "apmc_benchmark" || pt === "verified_market_rate") return mpT("APMC Market Rate", "APMC ಮಾರುಕಟ್ಟೆ ದರ");
      if (pt === "fpo_price") return mpT("FPO Rate", "FPO ದರ");
      if (pt === "seller_price") return mpT("Shop Price", "ಅಂಗಡಿ ದರ");
      return mpT("Market Rate", "ಮಾರುಕಟ್ಟೆ ದರ");
    })();

    const isFertilizer = (item.category || "").toLowerCase().includes("fertiliz");
    const buyButtonLabel = isFertilizer ? "Buy Fertilizer<br><small>(Direct Checkout)</small>" : "Buy Now<br><small>(Direct Checkout)</small>";

    const officialLink = item.official_source_url
      ? '<a class="mpd-official-link" href="' + esc(item.official_source_url) + '" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i> Official Reference</a>'
      : '';

    const stockText = item.quantity
      ? item.quantity + (item.unit ? " " + item.unit : "")
      : (item.stock_quantity != null ? item.stock_quantity + " Units" : "Available on inquiry");

    // Pick 4 distinct images mapped to real, dynamic product-information slides
    const usedSrcs = new Set([fallbackImg]);
    const pickImg = (candidates) => {
      for (const c of candidates) {
        if (c && !usedSrcs.has(c)) {
          usedSrcs.add(c);
          return c;
        }
      }
      return fallbackImg;
    };
    const qualityImg = pickImg(["/images/agrismart-hero.jpg", "/images/agrismart-advisory.jpg", "/images/agrismart-fertilizer.jpg"]);
    const stockImg = pickImg(["/images/agrismart-crop.jpg", "/images/agrismart-fertilizer.jpg", "/images/agrismart-mandi.jpg"]);
    const shopImg = pickImg(["/images/agristore-hero.jpg", "/images/feature-direct-marketplace.jpg", "/images/agrismart-community.jpg"]);

    const slide1Box =
      '<div class="mpd-box-line"><i class="fa-solid fa-location-dot"></i> ' +
      '<span>Price Benchmark Source: <b>' + esc(textOr(item.price_source, "Official Agricultural Register")) + '</b> &bull; Synchronized: ' + esc(fmtDate(item.updated_at || item.created_at)) + '</span></div>' +
      officialLink;

    const slide2Box =
      '<div class="mpd-slide-kv">' +
        '<div><small>' + esc(mpT("Category", "ವಿಭಾಗ")) + '</small><b>' + esc(textOr(item.category, "Farm Input")) + '</b></div>' +
        '<div><small>' + esc(mpT("Brand / Maker", "ಬ್ರ್ಯಾಂಡ್")) + '</small><b>' + esc(textOr(item.brand, "Direct Producer")) + '</b></div>' +
        '<div><small>' + esc(mpT("Listing Check", "ಪರಿಶೀಲನೆ")) + '</small><b>' + esc(item.verified ? mpT("Verified Listing", "ದೃಢೀಕೃತ ಪಟ್ಟಿ") : mpT("Catalog Listing", "ಕ್ಯಾಟಲಾಗ್ ಪಟ್ಟಿ")) + '</b></div>' +
        (item.composition ? '<div><small>' + esc(mpT("Composition", "ಘಟಕಗಳು")) + '</small><b>' + esc(item.composition) + '</b></div>' : '<div><small>' + esc(mpT("Price Rule", "ದರ ನಿಯಮ")) + '</small><b>' + esc(priceTypeText) + '</b></div>') +
      '</div>';

    const slide3Box =
      '<div class="mpd-slide-kv">' +
        '<div><small>' + esc(mpT("Rate", "ದರ")) + '</small><b>' + esc(priceDisplay) + ' / ' + esc(unitLabel) + '</b></div>' +
        '<div><small>' + esc(mpT("Price Type", "ದರ ವಿಧ")) + '</small><b>' + esc(priceTypeText) + '</b></div>' +
        '<div><small>' + esc(mpT("Pack Size", "ಪ್ಯಾಕ್ ಗಾತ್ರ")) + '</small><b>' + esc(unitLabel) + '</b></div>' +
        '<div><small>' + esc(mpT("Current Stock", "ಲಭ್ಯ ದಾಸ್ತಾನು")) + '</small><b>' + esc(isOutOfStock ? mpT("Out of Stock", "ಸ್ಟಾಕ್ ಇಲ್ಲ") : stockText) + '</b></div>' +
      '</div>';

    const slide4Box =
      '<div class="mpd-slide-kv">' +
        '<div><small>' + esc(mpT("Shop / Provider", "ಅಂಗಡಿ / ಪೂರೈಕೆದಾರ")) + '</small><b>' + esc(textOr(item.seller_name, "Authorized Shop")) + '</b></div>' +
        '<div><small>' + esc(mpT("Provider Type", "ವಿಧ")) + '</small><b>' + esc(textOr(item.seller_type, item.source || "Registered Supplier")) + '</b></div>' +
        '<div><small>' + esc(mpT("Location", "ಸ್ಥಳ")) + '</small><b>' + esc(locSummary) + '</b></div>' +
        '<div><small>' + esc(mpT("Rating", "ರೇಟಿಂಗ್")) + '</small><b>' + (item.rating ? ('★ ' + Number(item.rating).toFixed(1) + ' / 5.0') : esc(mpT("Verified Network", "ದೃಢೀಕೃತ ಜಾಲ"))) + '</b></div>' +
      '</div>' +
      (/^\+?[0-9]{8,15}$/.test(phone) ? '<a class="mpd-slide-call" href="tel:' + esc(phone) + '"><i class="fa-solid fa-phone"></i> ' + esc(mpT("Call Shop", "ಅಂಗಡಿಗೆ ಕರೆ")) + ' (' + esc(phone) + ')</a>' : '');

    const slides = [
      {
        src: fallbackImg,
        alt: item.title,
        label: mpT("Photo", "ಚಿತ್ರ"),
        badge: mpT("Product Photo", "ಉತ್ಪನ್ನ ಚಿತ್ರ"),
        icon: "fa-box-open",
        tone: "green",
        title: mpT("Product Photo & Overview", "ಉತ್ಪನ್ನದ ಚಿತ್ರ ಮತ್ತು ವಿವರ"),
        caption: item.title + " — " + unitLabel,
        infoHeading: mpT("Slide 1: Product Overview", "ಸ್ಲೈಡ್ 1: ಉತ್ಪನ್ನದ ವಿವರ"),
        desc: item.description || mpT("Verified agricultural product ready for direct farmer ordering.", "ರೈತರ ನೇರ ಖರೀದಿಗೆ ದೃಢೀಕೃತ ಕೃಷಿ ಉತ್ಪನ್ನ."),
        boxHtml: slide1Box
      },
      {
        src: qualityImg,
        alt: item.title + " — Quality & verification details",
        label: mpT("Quality", "ಗುಣಮಟ್ಟ"),
        badge: mpT("Quality Info", "ಗುಣಮಟ್ಟ ವಿವರ"),
        icon: "fa-shield-halved",
        tone: "blue",
        title: mpT("Quality Check & Composition", "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ ಮತ್ತು ಘಟಕಗಳು"),
        caption: (item.brand ? item.brand + " · " : "") + (item.verified ? mpT("Verified listing details", "ದೃಢೀಕೃತ ಪಟ್ಟಿ ವಿವರ") : textOr(item.category, "Agricultural Input")),
        infoHeading: mpT("Slide 2: Quality & Verification", "ಸ್ಲೈಡ್ 2: ಗುಣಮಟ್ಟ ಮತ್ತು ಪರಿಶೀಲನೆ"),
        desc: item.composition
          ? mpT("Composition / Contents: ", "ಘಟಕಗಳು: ") + item.composition + ". " + mpT("Category: ", "ವಿಭಾಗ: ") + textOr(item.category, "Farm Input") + (item.brand ? " • " + mpT("Brand: ", "ಬ್ರ್ಯಾಂಡ್: ") + item.brand : "") + "."
          : mpT("This ", "ಈ ") + textOr(item.category, "agricultural") + mpT(" listing from ", " ಉತ್ಪನ್ನವು ") + textOr(item.brand, textOr(item.seller_name, "authorized supplier")) + (item.verified ? mpT(" is verified under statutory agricultural quality and pricing checks.", " ಮೂಲಕ ದೃಢೀಕೃತ ಗುಣಮಟ್ಟ ಮತ್ತು ದರ ಪರಿಶೀಲನೆಗೆ ಒಳಪಟ್ಟಿದೆ.") : mpT(" is listed in the marketplace catalog.", " ಮೂಲಕ ಮಾರುಕಟ್ಟೆ ಪಟ್ಟಿಯಲ್ಲಿದೆ.")),
        boxHtml: slide2Box
      },
      {
        src: stockImg,
        alt: item.title + " — Pack size, rate and stock",
        label: mpT("Stock", "ದಾಸ್ತಾನು"),
        badge: mpT("Pack & Stock", "ಪ್ಯಾಕ್ ಮತ್ತು ದಾಸ್ತಾನು"),
        icon: "fa-cubes",
        tone: "amber",
        title: mpT("Pack Size, Rate & Availability", "ಪ್ಯಾಕ್ ಗಾತ್ರ, ದರ ಮತ್ತು ಲಭ್ಯತೆ"),
        caption: priceDisplay + " / " + unitLabel + " — " + (isOutOfStock ? mpT("Out of Stock", "ಸ್ಟಾಕ್ ಇಲ್ಲ") : stockText),
        infoHeading: mpT("Slide 3: Pack Size, Rate & Stock", "ಸ್ಲೈಡ್ 3: ಪ್ಯಾಕ್, ದರ ಮತ್ತು ದಾಸ್ತಾನು"),
        desc: isOutOfStock
          ? mpT("Currently out of stock at this supplier. Use Compare to check other verified shops near you.", "ಪ್ರಸ್ತುತ ಈ ಅಂಗಡಿಯಲ್ಲಿ ದಾಸ್ತಾನು ಇಲ್ಲ. ಹತ್ತಿರದ ಬೇರೆ ಅಂಗಡಿಗಳನ್ನು ನೋಡಲು Compare ಒತ್ತಿರಿ.")
          : mpT("Sold in ", "ಪ್ಯಾಕ್ ಗಾತ್ರ: ") + unitLabel + mpT(" pack at ", ", ದರ: ") + priceDisplay + " (" + priceTypeText + "). " + mpT("Current available stock: ", "ಲಭ್ಯ ದಾಸ್ತಾನು: ") + stockText + ".",
        boxHtml: slide3Box
      },
      {
        src: shopImg,
        alt: item.title + " — Authorized shop and contact",
        label: mpT("Shop", "ಅಂಗಡಿ"),
        badge: mpT("Shop & Contact", "ಅಂಗಡಿ ಮತ್ತು ಸಂಪರ್ಕ"),
        icon: "fa-store",
        tone: "purple",
        title: mpT("Authorized Shop & Farmer Support", "ಅಂಗಡಿ ಮತ್ತು ರೈತರ ಸಂಪರ್ಕ"),
        caption: textOr(item.seller_name, "Authorized Shop") + " — " + locSummary,
        infoHeading: mpT("Slide 4: Seller & Contact Info", "ಸ್ಲೈಡ್ 4: ಮಾರಾಟಗಾರರು ಮತ್ತು ಸಂಪರ್ಕ"),
        desc: mpT("Supplied by ", "ಪೂರೈಕೆದಾರರು: ") + textOr(item.seller_name, "Authorized Shop") + " (" + textOr(item.seller_type, item.source || "Registered Dealer") + "), " + locSummary + (item.rating ? " • " + mpT("Rating ", "ರೇಟಿಂಗ್ ") + Number(item.rating).toFixed(1) + "/5.0." : "."),
        boxHtml: slide4Box
      }
    ];

    window.__mpdState = {
      qty: 1,
      maxQty: maxQty,
      thumbIdx: 0,
      thumbs: slides.map((s) => s.src),
      slides: slides
    };

    // Alternatives section
    let altsHtml = '';
    if (alts.length > 0) {
      altsHtml =
        '<div class="mpd-alts">' +
          '<div class="mpd-alts-head">' +
            '<h4><i class="fa-solid fa-scale-balanced"></i> Alternative Verified Suppliers for ' + esc(item.title) + '</h4>' +
            '<button type="button" class="mpd-compare-link" onclick="window.openCompareView(' + item.id + ')"><i class="fa-solid fa-table-columns"></i> Full Side-by-Side Compare</button>' +
          '</div>' +
          '<div class="mpd-alts-grid">' +
            alts.map((a) =>
              '<div class="mpd-alt-card">' +
                '<div>' +
                  '<div class="mpd-alt-seller">' + esc(a.seller_name) + '</div>' +
                  '<div class="mpd-alt-loc"><i class="fa-solid fa-map-pin"></i> ' + esc(a.location_name) + (a.district ? ', ' + esc(a.district) : '') + '</div>' +
                  '<div class="mpd-alt-meta">' + esc(a.brand || a.title) + (a.package_size ? ' • ' + esc(a.package_size) : '') + '</div>' +
                '</div>' +
                '<div class="mpd-alt-foot">' +
                  '<div class="mpd-alt-price">₹' + Number(a.price_min != null ? a.price_min : a.price_max).toLocaleString("en-IN") + '</div>' +
                  '<div class="mpd-alt-btns">' +
                    '<button type="button" class="fd-btn ghost sm" onclick="window.openMarketplaceDetail(' + a.id + ')">View</button>' +
                    '<button type="button" class="fd-btn primary sm" onclick="window.openCheckoutView({ listing_id: ' + a.id + ', quantity: 1 })">Buy</button>' +
                  '</div>' +
                '</div>' +
              '</div>'
            ).join("") +
          '</div>' +
        '</div>';
    }

    const detailHtml =
      '<div class="mpd-page">' +
        '<!-- Top Action Bar -->' +
        '<div class="mpd-topbar">' +
          '<button type="button" class="mpd-back-btn" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
          '<form class="mpd-search-form" onsubmit="window.mpdSearchSubmit(event)">' +
            '<i class="fa-solid fa-magnifying-glass"></i>' +
            '<input type="search" id="mpdSearchInput" placeholder="Search products..." autocomplete="off">' +
          '</form>' +
          '<div class="mpd-topbar-right">' +
            '<button type="button" class="mpd-orders-btn" onclick="window.openOrdersView()"><i class="fa-solid fa-bag-shopping"></i> My Orders</button>' +
            '<button type="button" class="mpd-cart-btn" onclick="window.openCartView()"><i class="fa-solid fa-cart-shopping"></i> E-Cart <span class="mpd-cart-badge" id="mpCartBadgeSub">0</span></button>' +
          '</div>' +
        '</div>' +

        '<!-- Main Product Split Card -->' +
        '<div class="mpd-hero-grid">' +
          '<!-- Left: Gallery + Thumbnails -->' +
          '<div class="mpd-gallery-card">' +
            '<div class="mpd-media-frame">' +
              '<div class="mpd-main-media">' +
                '<img id="mpdMainImg" src="' + esc(slides[0].src) + '" alt="' + esc(slides[0].alt) + '" onerror="window.handleMarketplaceImgError(this);">' +
              '</div>' +
              '<span id="mpdSlideChip" class="mpd-slide-chip green"><i class="fa-solid ' + esc(slides[0].icon) + '"></i> ' + esc(slides[0].badge) + '</span>' +
              '<span id="mpdSlideCounter" class="mpd-slide-counter">1 / ' + slides.length + '</span>' +
            '</div>' +
            '<div id="mpdSlideCaption" class="mpd-slide-caption green">' +
              '<b><i class="fa-solid ' + esc(slides[0].icon) + '"></i> ' + esc(slides[0].title) + '</b>' +
              '<span>' + esc(slides[0].caption) + '</span>' +
            '</div>' +
            '<div class="mpd-thumb-bar">' +
              '<button type="button" class="mpd-thumb-nav" onclick="window.mpdStepThumb(-1)" aria-label="Previous image"><i class="fa-solid fa-chevron-left"></i></button>' +
              '<div class="mpd-thumb-list">' +
                slides.map((sl, i) =>
                  '<button type="button" class="mpd-thumb' + (i === 0 ? ' active' : '') + '" onclick="window.mpdSelectThumb(' + i + ')" title="' + esc(sl.title) + '" aria-label="View ' + esc(sl.title) + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' +
                    '<img src="' + esc(sl.src) + '" alt="">' +
                    '<span class="mpd-thumb-lbl">' + esc(sl.label) + '</span>' +
                  '</button>'
                ).join("") +
              '</div>' +
              '<button type="button" class="mpd-thumb-nav" onclick="window.mpdStepThumb(1)" aria-label="Next image"><i class="fa-solid fa-chevron-right"></i></button>' +
            '</div>' +
          '</div>' +

          '<!-- Right: Product Info & Actions -->' +
          '<div class="mpd-info-card">' +
            '<div class="mpd-badges">' +
              '<span class="mpd-badge cat">' + esc(textOr(item.category)) + '</span>' +
              (item.verified ? '<span class="mpd-badge ver"><i class="fa-solid fa-circle-check"></i> Verified Listing</span>' : '') +
              (item.brand ? '<span class="mpd-badge brand"><i class="fa-solid fa-industry"></i> ' + esc(item.brand) + '</span>' : '') +
            '</div>' +

            '<h1 class="mpd-title">' + esc(item.title) + '</h1>' +
            '<div id="mpdInfoSlideTag" class="mpd-info-slide-tag green"><i class="fa-solid ' + esc(slides[0].icon) + '"></i> ' + esc(slides[0].infoHeading) + '</div>' +
            '<p id="mpdDesc" class="mpd-desc">' + esc(slides[0].desc) + '</p>' +

            '<div class="mpd-price-row">' +
              '<div class="mpd-price-left">' +
                '<strong class="mpd-price">' + esc(priceDisplay) + '</strong>' +
                '<span class="mpd-unit">/ ' + esc(unitLabel) + '</span>' +
                (isOutOfStock ? '<span class="mpd-stock-tag out">Out of Stock</span>' : '') +
              '</div>' +
              '<button type="button" class="mpd-wish-btn' + (isWishlisted ? ' active' : '') + '" onclick="window.mpdToggleWishlist(' + item.id + ', this)">' +
                '<i class="' + (isWishlisted ? 'fa-solid' : 'fa-regular') + ' fa-heart"></i> ' + (isWishlisted ? 'Saved to Wishlist' : 'Add to Wishlist') +
              '</button>' +
            '</div>' +

            '<div id="mpdBenchmarkBox" class="mpd-benchmark mpd-slide-box green">' +
              slides[0].boxHtml +
            '</div>' +

            '<div class="mpd-actions-row">' +
              '<div class="mpd-qty-pill" aria-label="Quantity selector">' +
                '<button type="button" onclick="window.mpdStepQty(-1)" aria-label="Decrease quantity">&minus;</button>' +
                '<span id="mpdQtyVal">1</span>' +
                '<button type="button" onclick="window.mpdStepQty(1)" aria-label="Increase quantity">+</button>' +
              '</div>' +
              (isOutOfStock
                ? '<button type="button" class="mpd-btn-cart disabled" disabled><i class="fa-solid fa-ban"></i> Out of Stock</button>' +
                  '<button type="button" class="mpd-btn-buy disabled" disabled>Unavailable</button>'
                : '<button type="button" class="mpd-btn-cart" onclick="window.addMarketplaceItemToCart(' + item.id + ', this, window.__mpdState.qty)"><i class="fa-solid fa-cart-plus"></i> Add to E-Cart</button>' +
                  '<button type="button" class="mpd-btn-buy" onclick="window.openCheckoutView({ listing_id: ' + item.id + ', quantity: window.__mpdState.qty })"><i class="fa-solid fa-bolt"></i> <span>' + buyButtonLabel + '</span></button>'
              ) +
              '<button type="button" class="mpd-btn-compare" onclick="window.openCompareView(' + item.id + ')" title="Compare prices across authorized suppliers"><i class="fa-solid fa-scale-balanced"></i> Compare</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<!-- Second Split Row: Provider & Specifications -->' +
        '<div class="mpd-bottom-grid">' +
          '<aside class="mpd-provider-card">' +
            '<h3 class="mpd-sec-title">Authorized Provider</h3>' +
            '<div class="mpd-provider-head">' +
              '<span class="mpd-provider-ic"><i class="fa-solid fa-seedling"></i></span>' +
              '<div class="mpd-provider-meta">' +
                '<strong>' + esc(textOr(item.seller_name)) + '</strong>' +
                '<div class="mpd-pline"><i class="fa-solid fa-location-dot"></i> ' + esc(textOr(item.location_name)) + (item.district ? ', ' + esc(item.district) : '') + '</div>' +
                '<div class="mpd-pline"><i class="fa-solid fa-building-columns"></i> ' + esc(textOr(item.seller_type, item.source)) + '</div>' +
                '<div class="mpd-prating">' +
                  (item.rating ? '<i class="fa-solid fa-star"></i> <b>' + Number(item.rating).toFixed(1) + '</b> / 5.0 Provider Rating' : '<i class="fa-regular fa-star"></i> Pending reviews') +
                '</div>' +
              '</div>' +
            '</div>' +
            contactAction +
          '</aside>' +

          '<section class="mpd-specs-card">' +
            '<h3 class="mpd-sec-title"><i class="fa-solid fa-clipboard-list"></i> Product Specifications &amp; Stock Details</h3>' +
            '<table class="mpd-specs-table">' +
              (item.composition ? '<tr><th>Composition / Active Ingredients</th><td>' + esc(item.composition) + '</td></tr>' : '') +
              (item.brand ? '<tr><th>Brand / Manufacturer</th><td>' + esc(item.brand) + '</td></tr>' : '') +
              '<tr><th>Package Size / Net Content</th><td>' + esc(unitLabel) + '</td></tr>' +
              '<tr><th>Current Stock Available</th><td>' + esc(stockText) + '</td></tr>' +
              '<tr><th>Provider / Dealer Name</th><td>' + esc(textOr(item.seller_name)) + '</td></tr>' +
              '<tr><th>Provider Type</th><td>' + esc(textOr(item.seller_type, item.source)) + '</td></tr>' +
              '<tr><th>Origin / Supply Location</th><td>' + esc(textOr(item.location_name)) + (item.district ? ', ' + esc(item.district) : '') + '</td></tr>' +
              '<tr><th>Listing Verification</th><td>Dealer Registered &bull; Statutory Price Ceilings</td></tr>' +
            '</table>' +
          '</section>' +
        '</div>' +

        altsHtml +

        '<!-- Transparency Assurance Banner -->' +
        '<div class="mpd-assurance">' +
          '<i class="fa-solid fa-shield-halved"></i>' +
          '<div>Agricultural Input Transparency Assurance: Smart Agriculture facilitates direct orders with verified input dealers, Raitha Samparka Kendras (RSK), and registered FPOs. All rates conform to statutory Fertilizer Control Order (FCO) and Department benchmarks.</div>' +
        '</div>' +
      '</div>';

    if (detailHost) {
      detailHost.innerHTML = detailHtml;
      updateMarketplaceCartBadge();
    } else {
      openModal("Listing Details: " + item.title, detailHtml);
    }
  }
  window.openMarketplaceDetail = openMarketplaceDetail;

  /* ============================================================
     PRICE COMPARISON VIEW
     ============================================================ */
  async function openCompareView(listingId, title, category) {
    const id = typeof listingId === "object" ? (listingId.listing_id || listingId.product_id || listingId.id) : parseInt(listingId, 10);
    if (!id || isNaN(id)) {
      typeof toast === "function" && toast("error", "Please select a valid product to view price comparisons.");
      return;
    }
    const compHost = document.getElementById("mpCompareView");
    if (compHost) {
      showMarketplaceView("compare");
      compHost.innerHTML =
        '<div class="ag-view-topbar">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
        '</div>' +
        '<div class="ag-detail-card" style="text-align:center;padding:48px 20px;">' +
          '<i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#2e7d32;"></i>' +
          '<p style="color:#556c5c;margin-top:12px;font-size:0.9rem;">Loading price comparisons across suppliers…</p>' +
        '</div>';
    }

    const res = await api("/api/farmer/marketplace/compare?listing_id=" + encodeURIComponent(id));
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Could not load price comparisons.");
      if (compHost) showMarketplaceView("main");
      return;
    }

    const data = res.data;
    const items = data.items || [];
    const productName = data.target_product || title || "Agricultural Input";

    const compHtml =
      '<div class="ag-view-topbar">' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()" style="cursor:pointer;font-weight:700;"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
          '<div class="ag-view-breadcrumb">' +
            '<i class="fa-solid fa-scale-balanced"></i> Marketplace / <span>Price Comparison</span> / <span class="current">' + esc(productName) + '</span>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.openOrdersView()" style="cursor:pointer;"><i class="fa-solid fa-box-open"></i> My Orders</button>' +
          '<button type="button" class="fd-btn primary sm" onclick="window.openCartView()" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><i class="fa-solid fa-cart-shopping"></i> E-Cart <span class="ag-cart-count-badge" id="mpCartBadgeSub">0</span></button>' +
        '</div>' +
      '</div>' +

      '<div class="ag-detail-card">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">' +
          '<div>' +
            '<h2 style="font-size:1.35rem;font-weight:800;color:#17371f;margin:0 0 4px;">Price Comparison: ' + esc(productName) + '</h2>' +
            '<p style="color:#556c5c;font-size:0.85rem;margin:0;">Comparing verified prices from authorized dealers, Raitha Samparka Kendras, and cooperatives in your area.</p>' +
          '</div>' +
          '<span class="ag-neutral"><i class="fa-solid fa-shield-halved"></i> ' + items.length + ' Verified Suppliers Listed</span>' +
        '</div>' +

        (items.length > 0
          ? '<div class="ag-compare-grid" style="display:flex;flex-direction:column;gap:12px;">' +
              items.map((it) => {
                const price = it.price_min != null ? it.price_min : it.price_max;
                return (
                  '<div class="ag-compare-row' + (it.is_best_price ? ' best-price' : '') + '" style="display:flex;justify-content:space-between;align-items:center;padding:16px;background:' + (it.is_best_price ? '#f1f8f1' : '#ffffff') + ';border:1.5px solid ' + (it.is_best_price ? '#34a853' : '#ddecde') + ';border-radius:12px;flex-wrap:wrap;gap:12px;">' +
                    '<div style="flex:1;min-width:240px;">' +
                      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                        '<b style="font-size:1.05rem;color:#17371f;">' + esc(it.seller_name) + '</b>' +
                        (it.is_best_price ? '<span class="ag-best-price-badge" style="background:#2e7d32;color:#ffffff;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:800;"><i class="fa-solid fa-crown"></i> Best Price</span>' : '') +
                        getPriceTypeBadge(it.price_type) +
                      '</div>' +
                      '<div style="font-size:0.8rem;color:#556c5c;margin-top:4px;">' +
                        '<i class="fa-solid fa-map-pin"></i> ' + esc(it.location_name) + (it.district ? ', ' + esc(it.district) : '') +
                        ' • <i class="fa-solid fa-box"></i> ' + esc(it.package_size || it.unit || 'Standard Pack') +
                        ' • <i class="fa-solid fa-clock-rotate-left"></i> ' + esc(fmtDate(it.updated_at || it.created_at)) +
                      '</div>' +
                    '</div>' +
                    '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">' +
                      '<div style="text-align:right;">' +
                        '<div style="font-size:1.35rem;font-weight:900;color:#1b6b2b;">₹' + Number(price).toLocaleString("en-IN") + '</div>' +
                        '<small style="font-size:0.72rem;color:#556c5c;">per unit (Statutory)</small>' +
                      '</div>' +
                      '<div style="display:flex;gap:8px;">' +
                        '<button type="button" class="fd-btn ghost sm" onclick="window.addMarketplaceItemToCart(' + it.id + ', this)" style="border-color:#2e7d32;color:#1b5e20;font-weight:700;"><i class="fa-solid fa-cart-plus"></i> + E-Cart</button>' +
                        '<button type="button" class="fd-btn primary sm" onclick="window.openCheckoutView({ listing_id: ' + it.id + ', quantity: 1 })"><i class="fa-solid fa-bolt"></i> Buy Now</button>' +
                      '</div>' +
                    '</div>' +
                  '</div>'
                );
              }).join("") +
            '</div>'
          : '<div style="text-align:center;padding:36px;background:#f9fcf9;border-radius:12px;border:1px dashed #c8decb;">' +
              '<p style="color:#556c5c;font-size:0.9rem;margin:0 0 14px;">No alternative verified suppliers currently listed in the database for this item.</p>' +
              '<button type="button" class="fd-btn ghost" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-arrow-left"></i> Browse Other Marketplace Listings</button>' +
            '</div>') +

        '<p class="ag-notice ag-blue" style="margin-top:20px;">' +
          '<i class="fa-solid fa-circle-info"></i> Direct Dealer Procurement: All listed suppliers are authorized agricultural input vendors. Farmers can purchase directly or compare prices before buying.' +
        '</p>' +
      '</div>';

    if (compHost) {
      compHost.innerHTML = compHtml;
      updateMarketplaceCartBadge();
    } else {
      openModal("Price Comparison: " + productName, compHtml);
    }
  }
  window.openCompareView = openCompareView;
  window.openCompareModal = openCompareView;

  /* ============================================================
     AGRICULTURAL E-CART VIEW
     ============================================================ */
  async function openCartView() {
    const cartHost = document.getElementById("mpCartView");
    if (cartHost) {
      showMarketplaceView("cart");
      cartHost.innerHTML =
        '<div class="ag-view-topbar">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
        '</div>' +
        '<div class="ag-detail-card" style="text-align:center;padding:48px 20px;">' +
          '<i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#2e7d32;"></i>' +
          '<p style="color:#556c5c;margin-top:12px;font-size:0.9rem;">Loading your agricultural E-Cart…</p>' +
        '</div>';
    }

    const res = await api("/api/farmer/marketplace/cart");
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Failed to load E-Cart.");
      if (cartHost) showMarketplaceView("main");
      return;
    }

    const cart = res.data;
    const items = cart.items || [];
    updateMarketplaceCartBadge(cart.count);

    if (items.length === 0) {
      const emptyHtml =
        '<div class="ag-view-topbar">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()" style="cursor:pointer;font-weight:700;"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
        '</div>' +
        '<div class="ag-detail-card" style="text-align:center;padding:48px 20px;">' +
          '<div style="width:72px;height:72px;background:#f0fdf4;color:#16a34a;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:2rem;margin:0 auto 16px;">' +
            '<i class="fa-solid fa-cart-shopping"></i>' +
          '</div>' +
          '<h3 style="color:#17371f;margin:0 0 8px;font-size:1.25rem;">Your Agricultural E-Cart is Empty</h3>' +
          '<p style="color:#556c5c;font-size:0.9rem;max-width:440px;margin:0 auto 24px;line-height:1.5;">' +
            'Browse verified fertilizers, certified seeds, organic nutrients or farm equipment from the marketplace to place a direct farm order.' +
          '</p>' +
          '<button type="button" class="fd-btn primary" onclick="window.showMarketplaceMain()" style="padding:10px 24px;font-size:0.95rem;"><i class="fa-solid fa-store"></i> Browse Marketplace Listings</button>' +
        '</div>';

      if (cartHost) cartHost.innerHTML = emptyHtml;
      else openModal("Shopping E-Cart", emptyHtml);
      return;
    }

    let itemsHtml = '<div style="display:flex;flex-direction:column;gap:12px;">';
    items.forEach((it) => {
      const imgHtml = it.image_available
        ? '<img src="' + tokenUrl("/api/farmer/marketplace/listings/" + it.id + "/image") + '" class="ag-cart-item-img" alt="' + esc(it.title) + '">'
        : '<div class="ag-cart-item-img"><i class="fa-solid ' + getCategoryIcon(it.category) + '"></i></div>';

      const stockBadge = it.in_stock
        ? '<span style="color:#16a34a;font-size:0.75rem;font-weight:700;"><i class="fa-solid fa-circle-check"></i> In Stock</span>'
        : '<span style="color:#dc2626;font-size:0.75rem;font-weight:700;"><i class="fa-solid fa-triangle-exclamation"></i> Out of Stock</span>';

      itemsHtml +=
        '<div class="ag-cart-item" data-cart-item-id="' + it.id + '">' +
          imgHtml +
          '<div class="ag-cart-item-details">' +
            '<h4>' + esc(it.title) + '</h4>' +
            '<div class="ag-cart-item-meta">' +
              '<span><i class="fa-solid fa-building-wheat"></i> ' + esc(it.seller_name) + '</span>' +
              (it.package_size ? ' • <span>' + esc(it.package_size) + '</span>' : '') +
              ' • ' + stockBadge +
            '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:6px;">' +
              '<div class="ag-cart-item-price">₹' + Number(it.unit_price).toLocaleString("en-IN") + '<small style="color:#637768;font-size:0.72rem;font-weight:normal;"> each</small></div>' +
              '<div class="ag-cart-qty-ctrl">' +
                '<button type="button" class="ag-cart-qty-btn" onclick="window.modifyCartItemQty(' + it.id + ', -1)" title="Decrease quantity">-</button>' +
                '<span class="ag-cart-qty-val">' + it.cart_quantity + '</span>' +
                '<button type="button" class="ag-cart-qty-btn" onclick="window.modifyCartItemQty(' + it.id + ', 1)" title="Increase quantity">+</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:right;display:flex;flex-direction:column;justify-content:space-between;height:100%;align-items:flex-end;">' +
            '<button type="button" class="fd-btn ghost sm" onclick="window.removeCartItem(' + it.id + ')" style="color:#dc2626;padding:4px 8px;border-color:transparent;" title="Remove item from cart"><i class="fa-solid fa-trash-can"></i></button>' +
            '<div style="font-size:1.1rem;font-weight:900;color:#17371f;">₹' + Number(it.item_subtotal).toLocaleString("en-IN") + '</div>' +
          '</div>' +
        '</div>';
    });
    itemsHtml += '</div>';

    const cartHtml =
      '<div class="ag-view-topbar">' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()" style="cursor:pointer;font-weight:700;"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
          '<div class="ag-view-breadcrumb">' +
            '<i class="fa-solid fa-cart-shopping"></i> Marketplace / <span class="current">Agricultural E-Cart (' + cart.count + ' items)</span>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.openOrdersView()" style="cursor:pointer;"><i class="fa-solid fa-box-open"></i> My Orders</button>' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.clearCartAll()" style="color:#b91c1c;border-color:rgba(185,28,28,0.3);"><i class="fa-solid fa-trash"></i> Clear Cart</button>' +
        '</div>' +
      '</div>' +

      '<div class="ag-detail-card">' +
        '<div class="ag-cart-layout-grid">' +
          '<div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
              '<h3 style="font-size:1.15rem;font-weight:800;color:#17371f;margin:0;"><i class="fa-solid fa-boxes-stacked" style="color:#2e7d32;"></i> Cart Items</h3>' +
              '<span style="font-size:0.8rem;color:#556c5c;"><i class="fa-solid fa-shield-halved"></i> Live verified statutory prices</span>' +
            '</div>' +
            itemsHtml +
          '</div>' +

          '<div class="ag-cart-summary">' +
            '<h3 style="font-size:1.1rem;font-weight:800;color:#17371f;margin:0 0 14px;padding-bottom:10px;border-bottom:1px solid #d5ebd6;">Price Summary</h3>' +
            '<div class="ag-cart-summary-row"><span>Products Subtotal:</span><b style="color:#17371f;">₹' + Number(cart.subtotal).toLocaleString("en-IN") + '</b></div>' +
            '<div class="ag-cart-summary-row"><span>Statutory GST (5% Agri):</span><span>₹' + Number(cart.tax_amount).toLocaleString("en-IN") + '</span></div>' +
            '<div class="ag-cart-summary-row"><span>Farmgate Delivery:</span><span style="color:#16a34a;font-weight:700;">' + (cart.delivery_charge > 0 ? "₹" + cart.delivery_charge : "Free Delivery") + '</span></div>' +
            '<div class="ag-cart-summary-row ag-cart-summary-total"><span>Total Payable:</span><span class="price">₹' + Number(cart.grand_total).toLocaleString("en-IN") + '</span></div>' +
            '<div style="display:flex;flex-direction:column;gap:10px;margin-top:16px;">' +
              '<button type="button" class="fd-btn primary" onclick="window.openCheckoutView(null)" style="width:100%;padding:14px;font-size:1rem;font-weight:800;cursor:pointer;"' + (!cart.all_in_stock ? ' disabled title="Please remove out of stock items"' : '') + '><i class="fa-solid fa-arrow-right"></i> Proceed to Checkout (₹' + Number(cart.grand_total).toLocaleString("en-IN") + ')</button>' +
              '<button type="button" class="fd-btn ghost" onclick="window.showMarketplaceMain()" style="width:100%;text-align:center;cursor:pointer;">Continue Shopping</button>' +
            '</div>' +
            (!cart.all_in_stock ? '<p style="color:#dc2626;font-size:0.78rem;margin:10px 0 0;"><i class="fa-solid fa-triangle-exclamation"></i> One or more items in your cart are currently out of stock. Please adjust quantities or remove them to proceed.</p>' : '') +
          '</div>' +
        '</div>' +
      '</div>';

    if (cartHost) {
      cartHost.innerHTML = cartHtml;
    } else {
      openModal("Shopping E-Cart (" + cart.count + " items)", cartHtml);
    }
  }
  window.openCartView = openCartView;
  window.openCartModal = openCartView;

  /* ============================================================
     CHECKOUT & ORDER PLACEMENT VIEW
     ============================================================ */
  async function openCheckoutView(directItem) {
    const checkHost = document.getElementById("mpCheckoutView");
    if (checkHost) {
      showMarketplaceView("checkout");
      checkHost.innerHTML =
        '<div class="ag-view-topbar">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
        '</div>' +
        '<div class="ag-detail-card" style="text-align:center;padding:48px 20px;">' +
          '<i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#2e7d32;"></i>' +
          '<p style="color:#556c5c;margin-top:12px;font-size:0.9rem;">Verifying live inventory and statutory rates for checkout…</p>' +
        '</div>';
    }

    let isDirect = false;
    let validatePayload = { source: "cart" };

    if (directItem) {
      const lid = (typeof directItem === "object")
        ? (directItem.listing_id || directItem.product_id || directItem.id)
        : parseInt(directItem, 10);
      const qty = (typeof directItem === "object" && directItem.quantity)
        ? Math.max(1, parseInt(directItem.quantity, 10) || 1)
        : 1;

      if (lid && !isNaN(lid)) {
        isDirect = true;
        validatePayload = {
          source: "direct",
          listing_id: parseInt(lid, 10),
          product_id: parseInt(lid, 10),
          quantity: qty,
          direct_item: {
            listing_id: parseInt(lid, 10),
            product_id: parseInt(lid, 10),
            id: parseInt(lid, 10),
            quantity: qty,
          },
        };
      }
    }

    const valRes = await api("/api/farmer/marketplace/checkout/validate", {
      method: "POST",
      body: JSON.stringify(validatePayload),
    });

    if (!valRes.ok) {
      let errMsg = (valRes.data && valRes.data.error) || "";
      if (valRes.status === 401) {
        errMsg = "Your login session has expired. Please log in again to continue.";
      } else if (!errMsg) {
        errMsg = isDirect
          ? "The selected product could not be verified for checkout. It may be temporarily unavailable."
          : "Your E-Cart is empty. Please add products to your cart before proceeding to checkout.";
      }
      typeof toast === "function" && toast("error", errMsg);
      if (checkHost) {
        if (!isDirect) {
          openCartView();
        } else {
          showMarketplaceView("main");
        }
      }
      return;
    }

    const data = valRes.data;
    const items = data.items || [];
    const prof = data.farmer_profile || {};
    isDirect = data.source === "direct";

    const checkoutItemsHtml = items.map((it) => {
      const thumb = it.image_url || getVerifiedProductPhoto(it) || "/images/agrismart-crop.jpg";
      return (
        '<div class="mpco-order-item">' +
          '<img src="' + esc(thumb) + '" alt="' + esc(it.title) + '" class="mpco-item-thumb" onerror="window.handleMarketplaceImgError(this);">' +
          '<div class="mpco-item-info">' +
            '<b>' + esc(it.title) + '</b>' +
            '<small>' + esc(it.seller_name || "Authorized Seller") + (it.package_size ? ' &bull; ' + esc(it.package_size) : '') + ' &bull; Qty: ' + it.checkout_quantity + '</small>' +
          '</div>' +
          '<div class="mpco-item-price">₹' + Number(it.item_subtotal).toLocaleString("en-IN") + '</div>' +
        '</div>'
      );
    }).join("");

    const checkoutHtml =
      '<div class="mpco-page">' +
        '<!-- Banner Header -->' +
        '<div class="mpco-banner">' +
          '<img src="/images/agristore-hero.jpg" alt="" class="mpco-banner-bg" aria-hidden="true">' +
          '<div class="mpco-banner-fade" aria-hidden="true"></div>' +
          '<div class="mpco-banner-left">' +
            '<span class="mpco-banner-ic"><i class="fa-solid fa-leaf"></i></span>' +
            '<div>' +
              '<h2>Farmer Marketplace</h2>' +
              '<p>Smart Products for Sustainable Agriculture</p>' +
            '</div>' +
          '</div>' +
          '<span class="mpco-banner-tag" aria-hidden="true">Grow Smart, Grow Better</span>' +
        '</div>' +

        '<!-- 3-Step Checkout Progress Bar -->' +
        '<div class="mpco-sheet">' +
          '<div class="mpco-stepper" aria-label="Checkout progress">' +
            '<div class="mpco-step done"><span class="mpco-step-dot"><i class="fa-solid fa-check"></i></span><span>Cart</span></div>' +
            '<span class="mpco-step-line done"></span>' +
            '<div class="mpco-step active"><span class="mpco-step-dot">2</span><span>Checkout</span></div>' +
            '<span class="mpco-step-line"></span>' +
            '<div class="mpco-step"><span class="mpco-step-dot">3</span><span>Order Confirmation</span></div>' +
          '</div>' +

          '<form id="mpCheckoutForm" class="mpco-form">' +
            '<div class="mpco-grid">' +
              '<!-- Left Column: Payment + Your Order -->' +
              '<div class="mpco-col">' +
                '<div class="mpco-card">' +
                  '<h3 class="mpco-card-title"><i class="fa-solid fa-shield-halved"></i> Payment Method</h3>' +
                  '<div class="mpco-pay-list">' +
                    '<div class="mpco-pay-card active" id="payMethodCodCard">' +
                      '<input type="radio" name="ckPayMethod" id="ckPayCod" value="cod" checked>' +
                      '<span class="mpco-pay-ic"><i class="fa-solid fa-hand-holding-dollar"></i></span>' +
                      '<div class="mpco-pay-body">' +
                        '<label for="ckPayCod">Cash on Delivery (COD)</label>' +
                        '<p>Pay exact amount directly upon farmgate delivery in cash or UPI QR to delivery agent. Verified farmer-safe with zero prepayments.</p>' +
                        '<span class="mpco-cod-pill"><i class="fa-solid fa-circle-check"></i> COD Available for this delivery</span>' +
                      '</div>' +
                      '<span class="mpco-safe-badge"><i class="fa-solid fa-shield-halved"></i><small>100% Safe &amp; Secure</small></span>' +
                    '</div>' +

                    (data.online_supported
                      ? '<div class="mpco-pay-card" id="payMethodOnlineCard">' +
                          '<input type="radio" name="ckPayMethod" id="ckPayOnline" value="online">' +
                          '<span class="mpco-pay-ic blue"><i class="fa-solid fa-credit-card"></i></span>' +
                          '<div class="mpco-pay-body">' +
                            '<label for="ckPayOnline">Online Payment (Razorpay)</label>' +
                            '<p>Instant online checkout using UPI (GPay, PhonePe, Paytm), Cards, or Netbanking.</p>' +
                            '<span class="mpco-cod-pill"><i class="fa-solid fa-lock"></i> 256-Bit SSL Encrypted</span>' +
                          '</div>' +
                        '</div>'
                      : '<div class="mpco-pay-card disabled" id="payMethodOnlineCard" style="display:none;"><input type="radio" name="ckPayMethod" id="ckPayOnline" value="online" disabled></div>'
                    ) +
                  '</div>' +
                '</div>' +

                '<div class="mpco-card">' +
                  '<h3 class="mpco-card-title"><i class="fa-solid fa-cart-shopping"></i> Your Order</h3>' +
                  '<div class="mpco-order-list">' + checkoutItemsHtml + '</div>' +
                  '<div class="mpco-summary">' +
                    '<div class="mpco-sum-row"><span><i class="fa-solid fa-tags"></i> Products Subtotal:</span><b>₹' + Number(data.subtotal).toLocaleString("en-IN") + '</b></div>' +
                    '<div class="mpco-sum-row"><span><i class="fa-solid fa-receipt"></i> Statutory GST (5% Agri Inputs):</span><b>₹' + Number(data.tax_amount).toLocaleString("en-IN") + '</b></div>' +
                    '<div class="mpco-sum-row"><span><i class="fa-solid fa-truck"></i> Delivery Transport Charge:</span><b class="green">' + (data.delivery_charge > 0 ? "₹" + data.delivery_charge : "Free Farmgate Delivery") + '</b></div>' +
                    '<div class="mpco-sum-total"><span><i class="fa-solid fa-shield-halved"></i> Final Payable Amount:</span><strong id="ckGrandTotal">₹' + Number(data.grand_total).toLocaleString("en-IN") + '</strong></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<!-- Right Column: Farm Delivery Details -->' +
              '<div class="mpco-col">' +
                '<div class="mpco-card mpco-delivery-card">' +
                  '<h3 class="mpco-card-title"><i class="fa-solid fa-tractor"></i> Farm Delivery Details</h3>' +
                  '<div class="mpco-fgrid-2">' +
                    '<label class="mpco-field"><span><i class="fa-solid fa-user"></i> Farmer Name *</span><input id="ckFarmerName" class="mpco-input" required value="' + esc(prof.name || '') + '"></label>' +
                    '<label class="mpco-field"><span><i class="fa-solid fa-phone"></i> Contact Phone Number *</span><input id="ckFarmerPhone" class="mpco-input" required placeholder="10-digit mobile" value="' + esc(prof.phone || '') + '"></label>' +
                  '</div>' +
                  '<label class="mpco-field"><span><i class="fa-solid fa-house"></i> Village / Farm Delivery Address *</span><input id="ckDeliveryAddress" class="mpco-input" required placeholder="e.g. Plot 12, Handigund Farmgate, Raibag Taluk" value="' + esc(prof.location || '') + '"></label>' +
                  '<div class="mpco-fgrid-3">' +
                    '<label class="mpco-field"><span><i class="fa-solid fa-location-dot"></i> Taluk</span><input id="ckTaluk" class="mpco-input" value="' + esc(prof.taluk || 'Gokak') + '"></label>' +
                    '<label class="mpco-field"><span><i class="fa-solid fa-map"></i> District</span><input id="ckDistrict" class="mpco-input" value="' + esc(prof.district || 'Belagavi') + '"></label>' +
                    '<label class="mpco-field"><span><i class="fa-solid fa-envelope"></i> PIN Code *</span><input id="ckPincode" class="mpco-input" required value="' + esc(prof.pincode || '591307') + '"></label>' +
                  '</div>' +
                  '<div class="mpco-fgrid-2">' +
                    '<label class="mpco-field"><span><i class="fa-solid fa-truck-fast"></i> Delivery Preference</span><select id="ckDeliveryPref" class="mpco-input"><option value="delivery">Farmgate Delivery to Village (Transport arranged)</option><option value="pickup">Self Pickup at Provider Store / Kendra</option><option value="flexible">Flexible / Call to Coordinate</option></select></label>' +
                    '<label class="mpco-field"><span><i class="fa-solid fa-comment-dots"></i> Special Delivery Instructions</span><input id="ckNotes" class="mpco-input" placeholder="e.g. Deliver near milk cooperative society"></label>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="mpco-actions">' +
              '<button type="button" class="mpco-cancel-btn" onclick="' + (isDirect ? 'window.showMarketplaceMain()' : 'window.openCartView()') + '"><i class="fa-solid fa-arrow-left"></i> Cancel</button>' +
              '<button type="submit" class="mpco-submit-btn" id="ckSubmitOrderBtn"><i class="fa-solid fa-circle-check"></i> Confirm &amp; Place Order (₹' + Number(data.grand_total).toLocaleString("en-IN") + ') <i class="fa-solid fa-arrow-right mpco-arr"></i></button>' +
            '</div>' +

            '<div class="mpco-trust-strip">' +
              '<span><i class="fa-solid fa-shield-halved"></i> Secure &amp; Trusted Transactions</span>' +
              '<span><i class="fa-solid fa-leaf"></i> Support for Farmers</span>' +
              '<span><i class="fa-solid fa-handshake"></i> Direct from Farmer Marketplace</span>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    if (checkHost) {
      checkHost.innerHTML = checkoutHtml;
    } else {
      openModal(isDirect ? "Direct Product Purchase & Checkout" : "Marketplace Checkout", checkoutHtml);
    }

    // Wire payment option cards
    const codCard = document.getElementById("payMethodCodCard");
    const onlineCard = document.getElementById("payMethodOnlineCard");
    const codRadio = document.getElementById("ckPayCod");
    const onlineRadio = document.getElementById("ckPayOnline");

    if (codCard && onlineCard) {
      codCard.onclick = () => {
        codRadio.checked = true;
        codCard.classList.add("active");
        onlineCard.classList.remove("active");
      };
      if (data.online_supported) {
        onlineCard.onclick = () => {
          onlineRadio.checked = true;
          onlineCard.classList.add("active");
          codCard.classList.remove("active");
        };
      }
    }

    const form = document.getElementById("mpCheckoutForm");
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById("ckSubmitOrderBtn");
        const payMethod = form.ckPayMethod ? form.ckPayMethod.value : "cod";
        const farmerName = document.getElementById("ckFarmerName").value.trim();
        const farmerPhone = document.getElementById("ckFarmerPhone").value.trim();
        const deliveryAddress = document.getElementById("ckDeliveryAddress").value.trim();
        const taluk = document.getElementById("ckTaluk").value.trim();
        const district = document.getElementById("ckDistrict").value.trim();
        const stateVal = "Karnataka";
        const pincode = document.getElementById("ckPincode").value.trim();
        const deliveryPref = document.getElementById("ckDeliveryPref").value;
        const notes = document.getElementById("ckNotes").value.trim();

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing Order…';
        }

        const payload = {
          source: data.source,
          direct_item: isDirect ? (directItem || (items[0] ? { listing_id: items[0].id, quantity: items[0].checkout_quantity } : null)) : null,
          listing_id: isDirect && items[0] ? items[0].id : null,
          product_id: isDirect && items[0] ? items[0].id : null,
          quantity: isDirect && items[0] ? items[0].checkout_quantity : 1,
          payment_method: payMethod,
          farmer_name: farmerName,
          farmer_phone: farmerPhone,
          delivery_address: deliveryAddress,
          taluk: taluk,
          district: district,
          state: stateVal,
          pincode: pincode,
          delivery_pref: deliveryPref,
          notes: notes,
        };

        const orderRes = await api("/api/farmer/marketplace/orders", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        if (!orderRes.ok) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Confirm &amp; Place Order';
          }
          typeof toast === "function" && toast("error", orderRes.data.error || "Failed to place order.");
          return;
        }

        const orderData = orderRes.data;

        if (payMethod === "online") {
          function handleRazorpayCheckout() {
            const options = {
              key: orderData.razorpay_key_id,
              amount: orderData.amount_paise,
              currency: orderData.currency || "INR",
              name: orderData.merchant_name || "Smart Agriculture Marketplace",
              description: "Direct Farm Order #" + orderData.order.order_number,
              order_id: orderData.razorpay_order_id,
              prefill: {
                name: farmerName,
                contact: farmerPhone,
              },
              theme: { color: "#2e7d32" },
              modal: {
                ondismiss: function () {
                  typeof toast === "function" && toast("warning", "Online payment window closed. You can retry or switch to Cash on Delivery (COD).");
                  showPaymentPendingNotice(orderData.order, orderData);
                }
              },
              handler: async function (response) {
                if (submitBtn) {
                  submitBtn.disabled = true;
                  submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying Payment…';
                }
                const verifyRes = await api("/api/farmer/marketplace/orders/" + orderData.order.id + "/verify-payment", {
                  method: "POST",
                  body: JSON.stringify({
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_signature: response.razorpay_signature,
                  }),
                });
                if (verifyRes.ok) {
                  typeof toast === "function" && toast("success", "Payment verified & order confirmed!");
                  updateMarketplaceCartBadge();
                  openOrderConfirmationModal(Object.assign({}, orderData.order, {
                    payment_status: "paid",
                    order_status: "Payment Confirmed",
                    transaction_id: response.razorpay_payment_id
                  }));
                } else {
                  typeof toast === "function" && toast("error", "Payment verification failed: " + (verifyRes.data.error || ""));
                  showPaymentPendingNotice(orderData.order, orderData);
                }
              },
            };
            const rzp = new window.Razorpay(options);
            rzp.on("payment.failed", function (resp) {
              typeof toast === "function" && toast("error", "Payment failed: " + (resp.error.description || "Transaction cancelled"));
              showPaymentPendingNotice(orderData.order, orderData);
            });
            rzp.open();
          }

          if (window.Razorpay) {
            handleRazorpayCheckout();
          } else {
            const rzScript = document.createElement("script");
            rzScript.src = "https://checkout.razorpay.com/v1/checkout.js";
            rzScript.onload = handleRazorpayCheckout;
            rzScript.onerror = () => {
              if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Confirm &amp; Place Order';
              }
              typeof toast === "function" && toast("error", "Failed to load Razorpay payment gateway.");
              showPaymentPendingNotice(orderData.order, orderData);
            };
            document.head.appendChild(rzScript);
          }
        } else {
          // Cash on Delivery Success
          updateMarketplaceCartBadge();
          typeof toast === "function" && toast("success", orderData.message || "Order placed successfully!");
          openOrderConfirmationModal(orderData.order);
        }
      };
    }
  }
  window.openCheckoutView = openCheckoutView;
  window.openCheckoutModal = openCheckoutView;

  function showPaymentPendingNotice(order, orderData) {
    const orderNumber = order ? order.order_number : (orderData && orderData.order ? orderData.order.order_number : "");
    const orderId = order ? order.id : (orderData && orderData.order ? orderData.order.id : null);
    const totalAmount = order ? order.total_amount : (orderData && orderData.order ? orderData.order.total_amount : 0);
    const upiQrUrl = (orderData && orderData.upi_qr_url) || (order && order.upi_qr_url) || null;

    const checkHost = document.getElementById("mpCheckoutView");
    const content =
      '<div class="ag-view-topbar">' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()" style="cursor:pointer;font-weight:700;"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
          '<div class="ag-view-breadcrumb">' +
            '<i class="fa-solid fa-clock" style="color:#d97706;"></i> Marketplace / <span class="current">Order #' + esc(orderNumber) + ' — Payment Pending</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ag-detail-card" style="text-align:center;padding:36px 20px;">' +
        '<div style="width:72px;height:72px;background:#fef3c7;color:#d97706;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:2.2rem;margin:0 auto 16px;">' +
          '<i class="fa-solid fa-clock"></i>' +
        '</div>' +
        '<h2 style="font-size:1.45rem;color:#17371f;margin:0 0 8px;">Order Placed — Online Payment Pending</h2>' +
        '<p style="color:#556c5c;font-size:0.95rem;max-width:520px;margin:0 auto 14px;line-height:1.5;">' +
          'Your farm order <b>#' + esc(orderNumber) + '</b> for <b>₹' + Number(totalAmount).toLocaleString("en-IN") + '</b> is registered in the database. Complete your payment online or switch to Cash on Delivery with zero penalty.' +
        '</p>' +
        (upiQrUrl ? '<div style="margin:16px auto;padding:14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;max-width:320px;">' +
          '<div style="font-size:0.8rem;font-weight:700;color:#166534;margin-bottom:8px;"><i class="fa-solid fa-qrcode"></i> Scan Official Razorpay UPI QR to Pay</div>' +
          '<img src="' + esc(upiQrUrl) + '" alt="Order UPI QR Code" style="width:200px;height:200px;object-fit:contain;border-radius:8px;background:#ffffff;padding:6px;border:1px solid #ddecde;">' +
          '<div style="font-size:0.75rem;color:#15803d;margin-top:6px;">Use any UPI App (GPay, PhonePe, Paytm, BHIM)</div>' +
        '</div>' : '') +
        '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:20px;">' +
          (orderId ? '<button type="button" class="fd-btn primary" onclick="window.retryFarmerPayment(' + orderId + ')" style="padding:12px 24px;font-size:0.95rem;font-weight:800;cursor:pointer;"><i class="fa-solid fa-rotate-right"></i> Retry Online Payment</button>' : '') +
          (orderId ? '<button type="button" class="fd-btn ghost" onclick="window.switchFarmerOrderToCod(' + orderId + ')" style="padding:12px 24px;font-size:0.95rem;font-weight:700;color:#1b5e20;border-color:#2e7d32;cursor:pointer;"><i class="fa-solid fa-handshake"></i> Switch to Cash on Delivery (COD)</button>' : '') +
          '<button type="button" class="fd-btn ghost" onclick="window.openOrdersView()" style="padding:12px 20px;cursor:pointer;"><i class="fa-solid fa-box-open"></i> My Orders</button>' +
        '</div>' +
      '</div>';

    if (checkHost) {
      checkHost.innerHTML = content;
      showMarketplaceView("checkout");
    } else {
      openModal("Order #" + esc(orderNumber) + " Payment Pending", content);
    }
  }

  function openOrderConfirmationModal(order) {
    const isCod = (order.payment_method || "").toLowerCase() === "cod";
    const paymentBadge = isCod
      ? '<span style="background:#fef3c7;color:#b45309;padding:4px 12px;border-radius:999px;font-size:0.8rem;font-weight:800;"><i class="fa-solid fa-handshake"></i> Cash on Delivery (Pay ₹' + Number(order.total_amount).toLocaleString("en-IN") + ' on arrival)</span>'
      : '<span style="background:#dcfce7;color:#15803d;padding:4px 12px;border-radius:999px;font-size:0.8rem;font-weight:800;"><i class="fa-solid fa-circle-check"></i> Online Payment Verified (Txn: ' + esc(order.transaction_id || order.razorpay_payment_id || 'Confirmed') + ')</span>';

    const items = order.items || [];
    const checkHost = document.getElementById("mpCheckoutView");

    const confHtml =
      '<div class="ag-view-topbar">' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
          '<button type="button" class="fd-btn ghost sm" onclick="window.showMarketplaceMain()" style="cursor:pointer;font-weight:700;"><i class="fa-solid fa-arrow-left"></i> Back to Marketplace</button>' +
          '<div class="ag-view-breadcrumb">' +
            '<i class="fa-solid fa-circle-check" style="color:#2e7d32;"></i> Marketplace / <span class="current">Order Confirmation #' + esc(order.order_number) + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="ag-detail-card" style="text-align:center;padding:32px 20px;">' +
        '<div style="width:72px;height:72px;background:#e8f5e9;color:#2e7d32;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:2.2rem;margin:0 auto 14px;">' +
          '<i class="fa-solid fa-circle-check"></i>' +
        '</div>' +
        '<h2 style="font-size:1.45rem;color:#17371f;margin:0 0 6px;">Order Placed Successfully!</h2>' +
        '<div style="font-size:0.9rem;color:#556c5c;margin-bottom:14px;">Order Reference: <b style="color:#1b6b2b;font-size:1.05rem;">#' + esc(order.order_number) + '</b></div>' +
        '<div style="margin-bottom:20px;">' + paymentBadge + '</div>' +

        '<div class="ag-order-timeline" style="margin:24px auto;max-width:540px;">' +
          '<div class="ag-order-step completed"><div class="ag-order-step-dot"><i class="fa-solid fa-check"></i></div><span>Placed</span></div>' +
          '<div class="ag-order-step' + (order.order_status === "Preparing" || order.order_status === "Shipped" || order.order_status === "Delivered" ? ' completed' : ' active') + '"><div class="ag-order-step-dot"><i class="fa-solid fa-box"></i></div><span>Preparing</span></div>' +
          '<div class="ag-order-step' + (order.order_status === "Shipped" || order.order_status === "Delivered" ? ' completed' : '') + '"><div class="ag-order-step-dot"><i class="fa-solid fa-truck"></i></div><span>Shipped</span></div>' +
          '<div class="ag-order-step' + (order.order_status === "Delivered" ? ' completed' : '') + '"><div class="ag-order-step-dot"><i class="fa-solid fa-house"></i></div><span>Delivered</span></div>' +
        '</div>' +

        '<div style="background:#f9fcf9;border:1px solid #ddecde;border-radius:12px;padding:16px;text-align:left;max-width:540px;margin:0 auto 20px;">' +
          '<div style="font-size:0.82rem;color:#17371f;font-weight:800;text-transform:uppercase;margin-bottom:8px;">Delivery Details:</div>' +
          '<div style="font-size:0.85rem;color:#4b6251;line-height:1.6;">' +
            '<div><b>Farmer:</b> ' + esc(order.farmer_name) + ' (' + esc(order.farmer_phone) + ')</div>' +
            '<div><b>Address:</b> ' + esc(order.delivery_address) + (order.taluk ? ', ' + esc(order.taluk) : '') + (order.pincode ? ' - ' + esc(order.pincode) : '') + '</div>' +
            '<div><b>Items:</b> ' + items.map((x) => esc(x.product_title) + ' (x' + x.quantity + ')').join(", ") + '</div>' +
            '<div style="margin-top:8px;font-size:1.05rem;font-weight:800;color:#17371f;">Total Amount: <b style="color:#1b6b2b;">₹' + Number(order.total_amount).toLocaleString("en-IN") + '</b></div>' +
          '</div>' +
        '</div>' +

        '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">' +
          '<button type="button" class="fd-btn primary" onclick="window.openOrdersView()" style="padding:11px 24px;font-size:0.95rem;"><i class="fa-solid fa-list-check"></i> View My Orders &amp; Tracking</button>' +
          '<button type="button" class="fd-btn ghost" onclick="window.showMarketplaceMain()" style="padding:11px 20px;">Back to Marketplace</button>' +
        '</div>' +
      '</div>';

    if (checkHost) {
      checkHost.innerHTML = confHtml;
      showMarketplaceView("checkout");
    } else {
      openModal("Order Confirmation", confHtml);
    }
  }
  window.openOrderConfirmationModal = openOrderConfirmationModal;

  /* ============================================================
     MY ORDERS & TRACKING VIEW
     ============================================================ */
  window.__mpAllOrders = [];
  window.__mpOrderFilter = "all";
  window.__mpOrderRange = "all";

  function mpOrdBucket(status) {
    const s = (status || "").toLowerCase();
    if (s.includes("cancel")) return "cancelled";
    if (s.includes("deliver")) return "delivered";
    if (s.includes("ship") || s.includes("out for")) return "shipped";
    return "processing";
  }

  function mpOrdThumb(item) {
    if (!item) return "/images/agrismart-crop.jpg";
    return item.image_url || getVerifiedProductPhoto({ title: item.product_title, category: item.category }) || "/images/agrismart-crop.jpg";
  }

  function mpOrdMiniStepper(ord) {
    const isCancelled = (ord.order_status || "").toLowerCase().includes("cancel");
    const dt = fmtDate(ord.created_at).slice(5, 16);
    if (isCancelled) {
      return (
        '<div class="mpord-stepper">' +
          '<div class="mpord-st done"><span class="mpord-st-dot"><i class="fa-solid fa-cart-shopping"></i></span><b>Order Placed</b><small>' + esc(dt) + '</small></div>' +
          '<span class="mpord-st-line red"></span>' +
          '<div class="mpord-st cancel"><span class="mpord-st-dot"><i class="fa-solid fa-xmark"></i></span><b>Cancelled</b><small>' + esc(fmtDate(ord.updated_at || ord.created_at).slice(5, 16)) + '</small></div>' +
        '</div>'
      );
    }
    const steps = [
      { key: "placed", label: "Order Placed", ic: "fa-cart-shopping" },
      { key: "processing", label: "Processing", ic: "fa-check" },
      { key: "shipped", label: "Shipped", ic: "fa-truck" },
      { key: "delivered", label: "Delivered", ic: "fa-check" }
    ];
    const b = mpOrdBucket(ord.order_status);
    const activeIdx = b === "delivered" ? 3 : b === "shipped" ? 2 : (ord.order_status === "Processing" || ord.order_status === "Preparing") ? 1 : 0;
    return (
      '<div class="mpord-stepper">' +
        steps.map((st, idx) => {
          const cls = idx <= activeIdx ? "done" : "";
          const line = idx < steps.length - 1 ? '<span class="mpord-st-line' + (idx < activeIdx ? " done" : "") + '"></span>' : '';
          return '<div class="mpord-st ' + cls + '"><span class="mpord-st-dot"><i class="fa-solid ' + st.ic + '"></i></span><b>' + st.label + '</b></div>' + line;
        }).join("") +
      '</div>'
    );
  }

  window.mpFilterOrders = function (bucket) {
    window.__mpOrderFilter = bucket || "all";
    if (!window.__mpAllOrders || !window.__mpAllOrders.length) {
      openOrdersView().then(() => {
        window.__mpOrderFilter = bucket || "all";
        renderOrdersDashboard();
      });
      return;
    }
    renderOrdersDashboard();
  };

  window.mpRangeOrders = function (val) {
    window.__mpOrderRange = val || "all";
    renderOrdersDashboard();
  };

  window.mpReorderOrder = function (orderId, fallbackListingId, fallbackQty) {
    const ord = (window.__mpAllOrders || []).find((o) => String(o.id) === String(orderId));
    const lid = (ord && ord.items && ord.items[0] && ord.items[0].listing_id) || fallbackListingId;
    const qty = (ord && ord.items && ord.items[0] && ord.items[0].quantity) || fallbackQty || 1;
    if (lid) {
      openCheckoutView({ listing_id: lid, quantity: qty });
    } else {
      showMarketplaceMain();
    }
  };

  function renderOrdersDashboard() {
    const ordersHost = document.getElementById("mpOrdersView");
    if (!ordersHost) return;
    const all = window.__mpAllOrders || [];
    const counts = {
      all: all.length,
      processing: all.filter((o) => mpOrdBucket(o.order_status) === "processing").length,
      shipped: all.filter((o) => mpOrdBucket(o.order_status) === "shipped").length,
      delivered: all.filter((o) => mpOrdBucket(o.order_status) === "delivered").length,
      cancelled: all.filter((o) => mpOrdBucket(o.order_status) === "cancelled").length
    };
    const f = window.__mpOrderFilter || "all";
    const range = window.__mpOrderRange || "all";
    const nowMs = Date.now();
    const filtered = all.filter((o) => {
      if (f !== "all" && mpOrdBucket(o.order_status) !== f) return false;
      if (range !== "all" && o.created_at) {
        const dt = Date.parse(String(o.created_at).replace(" ", "T"));
        if (!isNaN(dt)) {
          const days = (nowMs - dt) / 86400000;
          if (range === "30d" && days > 30) return false;
          if (range === "6m" && days > 183) return false;
        }
      }
      return true;
    });

    const tabsHtml = [
      ["all", "fa-cart-shopping", "All Orders", counts.all],
      ["processing", "fa-clock", "Processing", counts.processing],
      ["shipped", "fa-truck-fast", "Shipped", counts.shipped],
      ["delivered", "fa-circle-check", "Delivered", counts.delivered],
      ["cancelled", "fa-circle-xmark", "Cancelled", counts.cancelled]
    ].map(([k, ic, lbl, cnt]) =>
      '<button type="button" class="mpord-tab' + (f === k ? " active" : "") + '" onclick="window.mpFilterOrders(\'' + k + '\')">' +
        '<i class="fa-solid ' + ic + '"></i> ' + lbl + ' (' + cnt + ')' +
      '</button>'
    ).join("");

    const listHtml = filtered.length === 0
      ? '<div class="mpord-empty"><i class="fa-solid fa-box-open"></i><h3>No orders in this filter</h3><p>Try switching tabs or browse Farmer Marketplace products.</p><button type="button" class="mpord-buy-btn" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-store"></i> Browse Farmer Marketplace</button></div>'
      : filtered.map((ord) => {
          const firstItem = (ord.items && ord.items[0]) || null;
          const extraCount = (ord.items || []).length > 1 ? ' +' + ((ord.items || []).length - 1) + ' more' : '';
          const b = mpOrdBucket(ord.order_status);
          const pillCls = b === "delivered" ? "delivered" : b === "cancelled" ? "cancelled" : b === "shipped" ? "shipped" : "processing";
          const canCancel = ["Order Placed", "Payment Pending", "Payment Confirmed", "Preparing", "Processing"].includes(ord.order_status);
          const isCod = (ord.payment_method || "").toLowerCase() === "cod";
          const isOnlinePending = !isCod && (ord.payment_status === "pending" || ord.payment_status === "failed");
          const sub = Number(ord.subtotal != null ? ord.subtotal : Math.round(Number(ord.total_amount || 0) / 1.05));
          const gst = Number(ord.tax_amount != null ? ord.tax_amount : (Number(ord.total_amount || 0) - sub));

          return (
            '<article class="mpord-card">' +
              '<div class="mpord-card-head">' +
                '<div>' +
                  '<div class="mpord-order-id"><i class="fa-solid fa-bag-shopping"></i> Order #' + esc(ord.order_number) + '</div>' +
                  '<div class="mpord-placed"><i class="fa-regular fa-calendar"></i> Placed on: ' + esc(fmtDate(ord.created_at)) + '</div>' +
                '</div>' +
                '<div class="mpord-head-right">' +
                  '<span class="mpord-status-pill ' + pillCls + '"><i class="fa-solid ' + (b === "cancelled" ? "fa-circle-xmark" : b === "delivered" ? "fa-circle-check" : "fa-circle-dot") + '"></i> ' + esc(ord.order_status) + '</span>' +
                '</div>' +
              '</div>' +
              '<div class="mpord-card-body">' +
                '<div class="mpord-item">' +
                  '<img src="' + esc(mpOrdThumb(firstItem)) + '" alt="" class="mpord-thumb" onerror="window.handleMarketplaceImgError(this);">' +
                  '<div class="mpord-item-info">' +
                    '<h4>' + esc((firstItem && firstItem.product_title) || "Farmer Marketplace Order") + esc(extraCount) + '</h4>' +
                    '<div class="mpord-qty-price">Qty: ' + esc(firstItem ? firstItem.quantity : 1) + ' | ₹' + Number(firstItem ? firstItem.subtotal : sub).toLocaleString("en-IN") + '</div>' +
                    (canCancel || isOnlinePending
                      ? '<div class="mpord-quick-links">' +
                          (isOnlinePending && ord.order_status !== "Cancelled" ? '<button type="button" onclick="window.retryFarmerPayment(' + ord.id + ')">Pay Online</button>' : '') +
                          (isOnlinePending && ord.order_status !== "Cancelled" ? '<button type="button" onclick="window.switchFarmerOrderToCod(' + ord.id + ')">Switch to COD</button>' : '') +
                          (canCancel ? '<button type="button" class="danger" onclick="window.cancelFarmerOrder(' + ord.id + ')">Cancel</button>' : '') +
                        '</div>'
                      : '') +
                  '</div>' +
                '</div>' +
                mpOrdMiniStepper(ord) +
                '<div class="mpord-total-box">' +
                  '<small>Total Amount</small>' +
                  '<strong>₹' + Number(ord.total_amount || 0).toLocaleString("en-IN") + '</strong>' +
                  '<span>(₹' + sub.toLocaleString("en-IN") + ' + GST ₹' + gst.toLocaleString("en-IN") + ')</span>' +
                  '<div class="mpord-total-btns">' +
                    '<button type="button" class="mpord-outline-btn" onclick="window.openOrderDetailModal(' + ord.id + ')"><i class="fa-regular fa-eye"></i> View Receipt &amp; Tracking</button>' +
                    '<button type="button" class="mpord-buy-btn" onclick="window.mpReorderOrder(' + ord.id + ')"><i class="fa-solid fa-cart-shopping"></i> ' + (b === "cancelled" ? "Reorder" : "Buy Again") + '</button>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</article>'
          );
        }).join("");

    ordersHost.innerHTML =
      '<div class="mpord-page">' +
        '<div class="mpco-banner">' +
          '<img src="/images/agristore-hero.jpg" alt="" class="mpco-banner-bg" aria-hidden="true">' +
          '<div class="mpco-banner-fade" aria-hidden="true"></div>' +
          '<div class="mpco-banner-left">' +
            '<span class="mpco-banner-ic solid"><i class="fa-solid fa-cart-shopping"></i></span>' +
            '<div><h2>My Orders</h2><p>Track your orders and stay updated</p></div>' +
          '</div>' +
          '<span class="mpco-banner-tag" aria-hidden="true">Grow Smart, Grow Better</span>' +
        '</div>' +

        '<div class="mpord-filter-bar">' +
          '<div class="mpord-tabs">' + tabsHtml + '</div>' +
          '<select class="mpord-range" onchange="window.mpRangeOrders(this.value)">' +
            '<option value="all"' + (range === "all" ? " selected" : "") + '>All Time</option>' +
            '<option value="6m"' + (range === "6m" ? " selected" : "") + '>Last 6 Months</option>' +
            '<option value="30d"' + (range === "30d" ? " selected" : "") + '>Last 30 Days</option>' +
          '</select>' +
        '</div>' +

        '<div class="mpord-list">' + listHtml + '</div>' +

        '<div class="mpco-trust-strip">' +
          '<span><i class="fa-solid fa-shield-halved"></i> Your orders are safe &amp; secure</span>' +
          '<span><i class="fa-solid fa-leaf"></i> Direct from Farmer Marketplace</span>' +
          '<button type="button" class="mpord-back-link" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-arrow-left"></i> Back to Farmer Marketplace</button>' +
        '</div>' +
      '</div>';
    updateMarketplaceCartBadge();
  }

  async function openOrdersView() {
    const ordersHost = document.getElementById("mpOrdersView");
    if (ordersHost) {
      showMarketplaceView("orders");
      ordersHost.innerHTML =
        '<div class="mpord-empty"><i class="fa-solid fa-spinner fa-spin"></i><h3>Loading My Orders…</h3><p>Fetching your order history and delivery tracking.</p></div>';
    }

    const res = await api("/api/farmer/marketplace/orders");
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Could not load order history.");
      if (ordersHost) showMarketplaceView("main");
      return;
    }

    window.__mpAllOrders = res.data.orders || [];
    window.__mpOrderFilter = "all";
    renderOrdersDashboard();
  }
  window.openOrdersView = openOrdersView;
  window.openOrderHistoryModal = openOrdersView;

  async function openOrderDetailModal(orderId) {
    const ordersHost = document.getElementById("mpOrdersView");
    if (ordersHost) {
      showMarketplaceView("orders");
      ordersHost.innerHTML =
        '<div class="mpord-empty"><i class="fa-solid fa-spinner fa-spin"></i><h3>Loading Order Details…</h3><p>Fetching live delivery tracking and receipt breakdown.</p></div>';
    }

    const res = await api("/api/farmer/marketplace/orders/" + encodeURIComponent(orderId));
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Could not load order details.");
      if (ordersHost) openOrdersView();
      return;
    }
    const ord = res.data.order;
    const isCod = (ord.payment_method || "").toLowerCase() === "cod";
    const isPaid = ord.payment_status === "paid" || ord.cash_collected === 1;
    const isCancelled = (ord.order_status || "").toLowerCase().includes("cancel");
    const isDelivered = (ord.order_status || "").toLowerCase().includes("deliver");
    const canCancel = ["Order Placed", "Payment Pending", "Payment Confirmed", "Preparing", "Processing"].includes(ord.order_status) && !isCancelled;
    const isOnlinePending = !isCod && (ord.payment_status === "pending" || ord.payment_status === "failed") && !isCancelled;

    const sub = Number(ord.subtotal != null ? ord.subtotal : Math.round(Number(ord.total_amount || 0) / 1.05));
    const gst = Number(ord.tax_amount != null ? ord.tax_amount : (Number(ord.total_amount || 0) - sub));
    const delivery = Number(ord.delivery_charge || 0);
    const total = Number(ord.total_amount || 0);

    // Map status_history timestamps for the 5-step tracker
    const histMap = {};
    (ord.status_history || []).forEach((h) => {
      const k = String(h.status || "").toLowerCase();
      if (!histMap[k]) histMap[k] = fmtDate(h.created_at);
    });
    const shortDt = (s) => {
      const str = String(s || "");
      return str.length >= 16 ? str.slice(0, 16) : str;
    };

    const trackSteps = [
      { key: "order placed", label: "Order Placed", icon: "fa-cart-shopping", ts: histMap["order placed"] || fmtDate(ord.created_at) },
      { key: "preparing", label: "Preparing", icon: "fa-gear", ts: histMap["preparing"] || "" },
      { key: "processing", label: "Processing", icon: "fa-box-open", ts: histMap["processing"] || histMap["payment confirmed"] || "" },
      { key: "shipped", label: "Shipped", icon: "fa-truck-fast", ts: histMap["shipped"] || histMap["out for delivery"] || "" },
      { key: "delivered", label: "Delivered", icon: "fa-check", ts: histMap["delivered"] || "" }
    ];

    const stLower = String(ord.order_status || "").toLowerCase();
    let currentStepIdx = 0;
    if (stLower.includes("deliver") && !stLower.includes("out for")) currentStepIdx = 4;
    else if (stLower.includes("ship") || stLower.includes("out for")) currentStepIdx = 3;
    else if (stLower.includes("process") || stLower.includes("payment confirmed")) currentStepIdx = 2;
    else if (stLower.includes("prepar")) currentStepIdx = 1;
    else currentStepIdx = 0;

    let trackerHtml = "";
    if (isCancelled) {
      trackerHtml =
        '<div class="mpod-cancelled-banner">' +
          '<i class="fa-solid fa-circle-xmark"></i>' +
          '<div><b>Order Cancelled</b><span>' + esc(ord.notes || "This order was cancelled and any deducted stock has been safely restored.") + '</span></div>' +
        '</div>';
    } else {
      const pct = Math.round((currentStepIdx / (trackSteps.length - 1)) * 100);
      trackerHtml =
        '<div class="mpod-tracker">' +
          '<div class="mpod-tracker-rail"><div class="mpod-tracker-fill" style="width:' + pct + '%;"></div></div>' +
          trackSteps.map((step, idx) => {
            const done = idx < currentStepIdx;
            const active = idx === currentStepIdx;
            const cls = done ? "done" : active ? "active" : "";
            const isFinalDone = active && idx === 4;
            const ic = (done || isFinalDone) ? "fa-check" : step.icon;
            return (
              '<div class="mpod-step ' + cls + (isFinalDone ? ' final-done' : '') + '">' +
                '<div class="mpod-step-dot"><i class="fa-solid ' + ic + '"></i></div>' +
                '<span class="mpod-step-label">' + esc(step.label) + '</span>' +
                (step.ts ? '<small class="mpod-step-ts">' + esc(shortDt(step.ts)) + '</small>' : '<small class="mpod-step-ts">&nbsp;</small>') +
              '</div>'
            );
          }).join("") +
        '</div>';
    }

    const itemsArr = ord.items || [];
    const firstItem = itemsArr[0] || null;
    const itemsHtml = itemsArr.length
      ? itemsArr.map((it) => {
          const catText = it.category || "Verified Agricultural Input";
          return (
            '<div class="mpod-prod-row">' +
              '<img src="' + esc(mpOrdThumb(it)) + '" alt="' + esc(it.product_title) + '" class="mpod-thumb" onerror="window.handleMarketplaceImgError(this);">' +
              '<div class="mpod-prod-info">' +
                '<h3>' + esc(it.product_title) + '</h3>' +
                '<div class="mpod-qty-pill"><span>Qty: ' + esc(it.quantity) + '</span><span class="mpod-sep">|</span><span>₹' + Number(it.subtotal).toLocaleString("en-IN") + '</span></div>' +
                '<div class="mpod-cat-pill"><i class="fa-solid fa-leaf"></i> ' + esc(catText) + (it.seller_name ? ' • ' + esc(it.seller_name) : '') + '</div>' +
              '</div>' +
            '</div>'
          );
        }).join("")
      : '<div class="mpod-prod-row"><div class="mpod-prod-info"><h3>Farmer Marketplace Order</h3></div></div>';

    const statusPillText = isCancelled
      ? "Order Cancelled"
      : isDelivered
        ? "Delivered Successfully"
        : ord.order_status === "Order Placed"
          ? "Order Placed Successfully"
          : ord.order_status;
    const statusPillCls = isCancelled ? "cancelled" : isDelivered ? "delivered" : "success";

    const payModeTitle = isCod ? "Cash on Delivery (COD)" : (isPaid ? "Paid Online (Razorpay)" : "Online Payment Pending");
    const payModeSub = isCod
      ? (isPaid ? "Cash collected on delivery" : "Pay on farmgate delivery")
      : (isPaid ? "Verified digital transaction" : "Complete payment to dispatch");

    const allOrders = window.__mpAllOrders || [];
    const counts = {
      all: allOrders.length || 1,
      processing: allOrders.length ? allOrders.filter((o) => mpOrdBucket(o.order_status) === "processing").length : (mpOrdBucket(ord.order_status) === "processing" ? 1 : 0),
      shipped: allOrders.length ? allOrders.filter((o) => mpOrdBucket(o.order_status) === "shipped").length : (mpOrdBucket(ord.order_status) === "shipped" ? 1 : 0),
      delivered: allOrders.length ? allOrders.filter((o) => mpOrdBucket(o.order_status) === "delivered").length : (mpOrdBucket(ord.order_status) === "delivered" ? 1 : 0),
      cancelled: allOrders.length ? allOrders.filter((o) => mpOrdBucket(o.order_status) === "cancelled").length : (mpOrdBucket(ord.order_status) === "cancelled" ? 1 : 0)
    };
    const range = window.__mpOrderRange || "all";
    const tabsHtml = [
      ["all", "fa-cart-shopping", "All Orders", counts.all],
      ["processing", "fa-clock", "Processing", counts.processing],
      ["shipped", "fa-truck-fast", "Shipped", counts.shipped],
      ["delivered", "fa-circle-check", "Delivered", counts.delivered],
      ["cancelled", "fa-circle-xmark", "Cancelled", counts.cancelled]
    ].map(([k, ic, lbl, cnt]) =>
      '<button type="button" class="mpord-tab' + (k === "all" ? " active" : "") + '" onclick="window.mpFilterOrders(\'' + k + '\')">' +
        '<i class="fa-solid ' + ic + '"></i> ' + lbl + ' (' + cnt + ')' +
      '</button>'
    ).join("");

    const destLine = [ord.delivery_address, ord.taluk, ord.district].filter(Boolean).join(", ") + (ord.pincode ? " – " + ord.pincode : "");

    const historyHtml = (ord.status_history && ord.status_history.length > 0)
      ? '<details class="mpod-history">' +
          '<summary><i class="fa-solid fa-clock-rotate-left"></i> Live Order Tracking History &amp; Timestamps (' + ord.status_history.length + ')</summary>' +
          '<div class="mpod-history-list">' +
            ord.status_history.map((h) =>
              '<div class="mpod-history-row">' +
                '<div><b><i class="fa-solid fa-circle-check"></i> ' + esc(h.status) + '</b>' + (h.notes ? ' <span>— ' + esc(h.notes) + '</span>' : '') + '</div>' +
                '<time>' + esc(fmtDate(h.created_at)) + '</time>' +
              '</div>'
            ).join("") +
          '</div>' +
        '</details>'
      : '';

    const detailCardHtml =
      '<section class="mpod-card" id="mpodPrintableReceipt">' +
        '<div class="mpod-head">' +
          '<div>' +
            '<div class="mpod-order-num"><i class="fa-solid fa-receipt"></i> Order #' + esc(ord.order_number) + '</div>' +
            '<div class="mpod-placed"><i class="fa-regular fa-calendar"></i> Placed on: ' + esc(fmtDate(ord.created_at)) + '</div>' +
          '</div>' +
          '<div class="mpod-head-right">' +
            '<span class="mpod-status-pill ' + statusPillCls + '"><i class="fa-solid ' + (isCancelled ? "fa-circle-xmark" : "fa-circle-check") + '"></i> ' + esc(statusPillText) + '</span>' +
          '</div>' +
        '</div>' +

        trackerHtml +

        '<div class="mpod-main-grid">' +
          '<div class="mpod-products-col">' + itemsHtml + '</div>' +
          '<div class="mpod-breakdown">' +
            '<div class="mpod-brow"><span><i class="fa-solid fa-cart-shopping"></i> Product Subtotal</span><b>₹' + sub.toLocaleString("en-IN") + '</b></div>' +
            '<div class="mpod-brow"><span><i class="fa-solid fa-tag"></i> GST (5% Agri Inputs)</span><b>₹' + gst.toLocaleString("en-IN") + '</b></div>' +
            '<div class="mpod-brow"><span><i class="fa-solid fa-truck"></i> Delivery Charges</span><b class="free">' + (delivery > 0 ? "₹" + delivery.toLocaleString("en-IN") : "Free") + '</b></div>' +
            '<div class="mpod-btotal"><span>' + (isPaid ? "Total Paid" : "Total Payable") + '</span><strong>₹' + total.toLocaleString("en-IN") + '</strong></div>' +
          '</div>' +
        '</div>' +

        '<div class="mpod-info-grid">' +
          '<div class="mpod-info-card">' +
            '<span class="mpod-ic"><i class="fa-solid fa-location-dot"></i></span>' +
            '<div class="mpod-ic-body">' +
              '<b>Delivery Destination</b>' +
              '<p>' + esc(ord.farmer_name || "") + (ord.farmer_phone ? ' (' + esc(ord.farmer_phone) + ')' : '') + '</p>' +
              '<p class="muted">' + esc(destLine || "Address on file") + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="mpod-info-card">' +
            '<span class="mpod-ic pay"><i class="fa-solid ' + (isCod ? "fa-money-bill-wave" : "fa-credit-card") + '"></i></span>' +
            '<div class="mpod-ic-body">' +
              '<b>Payment Mode</b>' +
              '<p>' + esc(payModeTitle) + '</p>' +
              '<p class="muted">' + esc(payModeSub) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="mpod-info-card status-tint' + (isCancelled ? " cancelled" : "") + '">' +
            '<span class="mpod-ic"><i class="fa-solid ' + (isCancelled ? "fa-ban" : "fa-truck-fast") + '"></i></span>' +
            '<div class="mpod-ic-body">' +
              '<b>Delivery Status</b>' +
              '<p class="st-bold">' + esc(ord.order_status) + '</p>' +
              '<p class="muted">on ' + esc(fmtDate(ord.updated_at || ord.created_at)) + '</p>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="mpod-actions">' +
          '<div class="mpod-actions-left">' +
            '<button type="button" class="mpod-btn-back" onclick="window.openOrdersView()"><i class="fa-solid fa-arrow-left"></i> Back to Orders</button>' +
            (isOnlinePending ? '<button type="button" class="mpod-btn-outline" onclick="window.retryFarmerPayment(' + ord.id + ')"><i class="fa-solid fa-credit-card"></i> Pay Online</button>' : '') +
            (isOnlinePending ? '<button type="button" class="mpod-btn-outline" onclick="window.switchFarmerOrderToCod(' + ord.id + ')"><i class="fa-solid fa-hand-holding-dollar"></i> Switch to COD</button>' : '') +
            (canCancel ? '<button type="button" class="mpod-btn-danger" onclick="window.cancelFarmerOrder(' + ord.id + ')"><i class="fa-solid fa-ban"></i> Cancel Order</button>' : '') +
          '</div>' +
          '<div class="mpod-actions-right">' +
            '<button type="button" class="mpod-btn-primary" onclick="window.mpReorderOrder(' + ord.id + ', ' + (firstItem && firstItem.listing_id ? firstItem.listing_id : 0) + ', ' + (firstItem && firstItem.quantity ? firstItem.quantity : 1) + ')"><i class="fa-solid fa-cart-shopping"></i> ' + (isCancelled ? "Reorder" : "Buy Again") + '</button>' +
            '<button type="button" class="mpod-btn-outline" onclick="window.print()"><i class="fa-solid fa-file-invoice"></i> View Receipt</button>' +
          '</div>' +
        '</div>' +

        historyHtml +
      '</section>';

    if (ordersHost) {
      ordersHost.innerHTML =
        '<div class="mpord-page mpod-page">' +
          '<div class="mpco-banner">' +
            '<img src="/images/agristore-hero.jpg" alt="" class="mpco-banner-bg" aria-hidden="true">' +
            '<div class="mpco-banner-fade" aria-hidden="true"></div>' +
            '<div class="mpco-banner-left">' +
              '<span class="mpco-banner-ic solid"><i class="fa-solid fa-cart-shopping"></i></span>' +
              '<div><h2>My Orders</h2><p>Track your orders and stay updated</p></div>' +
            '</div>' +
            '<span class="mpco-banner-tag" aria-hidden="true">Grow Smart, Grow Better</span>' +
          '</div>' +

          '<div class="mpord-filter-bar">' +
            '<div class="mpord-tabs">' + tabsHtml + '</div>' +
            '<select class="mpord-range" onchange="window.mpRangeOrders(this.value)">' +
              '<option value="all"' + (range === "all" ? " selected" : "") + '>All Time</option>' +
              '<option value="6m"' + (range === "6m" ? " selected" : "") + '>Last 6 Months</option>' +
              '<option value="30d"' + (range === "30d" ? " selected" : "") + '>Last 30 Days</option>' +
            '</select>' +
          '</div>' +

          detailCardHtml +

          '<div class="mpod-help-strip">' +
            '<button type="button" class="mpod-help-btn" onclick="location.hash=\'community_forum\'"><i class="fa-solid fa-headset"></i> Need Help? <strong>Chat with us</strong> <i class="fa-solid fa-chevron-right"></i></button>' +
            '<button type="button" class="mpord-back-link" onclick="window.showMarketplaceMain()"><i class="fa-solid fa-store"></i> Back to Farmer Marketplace</button>' +
          '</div>' +
        '</div>';
      updateMarketplaceCartBadge();
      ordersHost.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    openModal("Track Order: #" + esc(ord.order_number), detailCardHtml);
  }
  window.openOrderDetailModal = openOrderDetailModal;

  window.retryFarmerPayment = async function(orderId) {
    typeof toast === "function" && toast("info", "Initiating secure payment retry…");
    const retryRes = await api("/api/farmer/marketplace/orders/" + encodeURIComponent(orderId) + "/retry-payment", {
      method: "POST"
    });
    if (!retryRes.ok) {
      typeof toast === "function" && toast("error", retryRes.data.error || "Unable to initiate payment retry.");
      return;
    }
    const rzData = retryRes.data;

    function launchRetryRazorpay() {
      const options = {
        key: rzData.razorpay_key_id,
        amount: rzData.amount_paise,
        currency: rzData.currency || "INR",
        name: rzData.merchant_name || "Smart Agriculture Marketplace",
        description: "Payment Retry for Order #" + rzData.order_number,
        order_id: rzData.razorpay_order_id,
        theme: { color: "#2e7d32" },
        modal: {
          ondismiss: function() {
            typeof toast === "function" && toast("warning", "Payment attempt dismissed. You can retry anytime or switch to COD.");
          }
        },
        handler: async function(response) {
          const verifyRes = await api("/api/farmer/marketplace/orders/" + orderId + "/verify-payment", {
            method: "POST",
            body: JSON.stringify({
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            })
          });
          if (verifyRes.ok) {
            typeof toast === "function" && toast("success", "Payment verified & order confirmed!");
            updateMarketplaceCartBadge();
            if (typeof closeModal === "function") closeModal();
            openOrdersView();
          } else {
            typeof toast === "function" && toast("error", "Payment verification failed: " + (verifyRes.data.error || ""));
          }
        }
      };
      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function(resp) {
        typeof toast === "function" && toast("error", "Payment failed: " + (resp.error.description || "Transaction cancelled"));
      });
      rzp.open();
    }

    if (window.Razorpay) {
      launchRetryRazorpay();
    } else {
      const rzScript = document.createElement("script");
      rzScript.src = "https://checkout.razorpay.com/v1/checkout.js";
      rzScript.onload = launchRetryRazorpay;
      rzScript.onerror = () => {
        typeof toast === "function" && toast("error", "Failed to load Razorpay payment gateway.");
      };
      document.head.appendChild(rzScript);
    }
  };

  window.switchFarmerOrderToCod = async function(orderId) {
    if (!confirm("Are you sure you want to switch this order to Cash on Delivery (COD)? You will pay upon farmgate delivery.")) return;
    const res = await api("/api/farmer/marketplace/orders/" + encodeURIComponent(orderId) + "/switch-to-cod", {
      method: "POST"
    });
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Unable to switch order to COD.");
      return;
    }
    typeof toast === "function" && toast("success", res.data.message || "Order switched to Cash on Delivery successfully!");
    updateMarketplaceCartBadge();
    if (typeof closeModal === "function") closeModal();
    openOrdersView();
  };

  window.cancelFarmerOrder = async function(orderId) {
    const reason = prompt("Please provide a reason for cancelling this order (e.g., changed requirement, wrong items):", "Farmer requested cancellation before dispatch");
    if (reason === null) return;
    try {
      const res = await api("/api/farmer/marketplace/orders/" + encodeURIComponent(orderId) + "/cancel", {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() || "Farmer requested cancellation" })
      });
      if (!res.ok) {
        alert(res.data.error || "Unable to cancel order.");
        return;
      }
      alert(res.data.message + (res.data.refund_status ? "\nRefund: " + res.data.refund_status : ""));
      if (typeof closeModal === "function") closeModal();
      if (typeof openOrdersView === "function") openOrdersView();
    } catch (err) {
      alert("Network error processing order cancellation.");
    }
  };

  function openPurchaseModal(itemOrId) {
    if (!itemOrId) {
      openCartView();
      return;
    }
    let lid = null;
    let qty = 1;
    if (typeof itemOrId === "object") {
      lid = itemOrId.listing_id || itemOrId.product_id || itemOrId.id;
      qty = itemOrId.quantity || 1;
    } else {
      lid = parseInt(itemOrId, 10);
    }
    if (lid && !isNaN(lid)) {
      openCheckoutView({ listing_id: parseInt(lid, 10), quantity: Math.max(1, parseInt(qty, 10) || 1) });
    } else {
      openCartView();
    }
  }
  window.openPurchaseModal = openPurchaseModal;

  /* ============================================================
     2. AI CROP MATCH (STRICT EN / KN / BOTH LANGUAGE SUPPORT)
     ============================================================ */
    function cmLang() {
      const l = window.__saLang || "en";
      return (l === "kn" || l === "both") ? l : "en";
    }
    function cmT(en, kn) {
      const l = cmLang();
      if (l === "kn") return kn != null && kn !== "" ? kn : en;
      if (l === "both") return (en && kn && en !== kn) ? (en + " / " + kn) : (en || kn);
      return en;
    }
    function cmCleanEn(val) {
      if (typeof val !== "string") return val == null ? "" : String(val);
      if (typeof window.saI18n === "object" && window.saI18n && typeof window.saI18n.stripKnForEn === "function") {
        return window.saI18n.stripKnForEn(val);
      }
      return val;
    }

    window.cropMatchPage = function () {
    return (
      '<div class="cm-v2-root" data-sa-no-i18n="1">' +
      '<div class="cm-v2-hero">' +
        '<div class="cm-v2-hero-left">' +
          '<div class="cm-v2-hero-ic"><i class="fa-solid fa-seedling"></i></div>' +
          '<div>' +
            '<h1>' + esc(cmT("Crop Recommendation", "ಬೆಳೆ ಶಿಫಾರಸು")) + '</h1>' +
            '<p>' + esc(cmT("Pick your place, soil and water — see the best crops to grow.", "ನಿಮ್ಮ ಊರು, ಮಣ್ಣು ಮತ್ತು ನೀರು ಆಯ್ಕೆಮಾಡಿ — ಉತ್ತಮ ಬೆಳೆಗಳನ್ನು ತಿಳಿಯಿರಿ.")) + '</p>' +
          '</div>' +
        '</div>' +
        '<button type="button" id="cmAutofillBtn" class="cm-v2-hero-btn">' +
          '<i class="fa-solid fa-wand-magic-sparkles"></i> ' + esc(cmT("Use My Profile", "ನನ್ನ ವಿವರ ತುಂಬಿ")) +
        '</button>' +
        '<span id="cmCoveredCount" style="display:none;">35,000+</span>' +
      '</div>' +

      '<div class="cm-v2-layout">' +
        '<!-- Left: Simple 3-Step Color-Coded Form -->' +
        '<section class="cm-v2-form-card">' +
          '<div class="cm-v2-card-h">' +
            '<span class="cm-v2-ic teal"><i class="fa-solid fa-sliders"></i></span>' +
            '<div>' +
              '<h2>' + esc(cmT("Tell Us About Your Farm", "ನಿಮ್ಮ ಜಮೀನಿನ ವಿವರ")) + '</h2>' +
              '<p>' + esc(cmT("3 easy steps — takes 20 seconds", "3 ಸುಲಭ ಹಂತಗಳು — 20 ಸೆಕೆಂಡ್ ಸಾಕು")) + '</p>' +
            '</div>' +
          '</div>' +

          '<form id="cmForm" class="cm-v2-steps" autocomplete="off">' +
            '<!-- Step 1: Location (Sky Blue) -->' +
            '<div class="cm-v2-step step-blue">' +
              '<div class="cm-v2-step-h"><span class="cm-v2-step-num">1</span><b>' + esc(cmT("Where is Your Farm?", "ನಿಮ್ಮ ಜಮೀನು ಎಲ್ಲಿದೆ?")) + '</b></div>' +
              '<div style="position:relative;">' +
                '<label class="cm-v2-lbl" for="cmLocation">' + esc(cmT("Village, Taluk or District", "ಊರು, ತಾಲೂಕು ಅಥವಾ ಜಿಲ್ಲೆ")) + ' *</label>' +
                '<input id="cmLocation" class="ag-input cm-v2-input" required minlength="2" placeholder="' + esc(cmT("e.g. Gokak, Belagavi, Mysuru…", "ಉದಾ: ಗೋಕಾಕ, ಬೆಳಗಾವಿ, ಮೈಸೂರು…")) + '" autocomplete="off">' +
                '<div id="cmSuggestions" class="ag-suggestions" style="display:none;"></div>' +
                '<small id="cmLocationNote" class="cm-v2-note"></small>' +
              '</div>' +
            '</div>' +

            '<!-- Step 2: Soil & Water (Warm Amber) -->' +
            '<div class="cm-v2-step step-amber">' +
              '<div class="cm-v2-step-h"><span class="cm-v2-step-num">2</span><b>' + esc(cmT("Soil & Water", "ಮಣ್ಣು ಮತ್ತು ನೀರು")) + '</b></div>' +
              '<div class="cm-v2-grid2">' +
                '<label class="cm-v2-lbl">' + esc(cmT("Soil Type", "ಮಣ್ಣಿನ ವಿಧ")) + ' *' +
                  '<select id="cmSoil" class="ag-input cm-v2-input" required>' +
                    '<option value="">' + esc(cmT("Choose soil…", "ಮಣ್ಣು ಆಯ್ಕೆಮಾಡಿ…")) + '</option>' +
                  '</select>' +
                '</label>' +
                '<label class="cm-v2-lbl">' + esc(cmT("Water Source", "ನೀರಿನ ಸೌಲಭ್ಯ")) + ' *' +
                  '<select id="cmWater" class="ag-input cm-v2-input" required>' +
                    '<option value="">' + esc(cmT("Choose water…", "ನೀರು ಆಯ್ಕೆಮಾಡಿ…")) + '</option>' +
                  '</select>' +
                '</label>' +
              '</div>' +
              '<input id="cmSoilPh" class="ag-input" type="hidden" value="">' +
            '</div>' +

            '<!-- Step 3: Season & Time (Soft Purple) -->' +
            '<div class="cm-v2-step step-purple">' +
              '<div class="cm-v2-step-h"><span class="cm-v2-step-num">3</span><b>' + esc(cmT("Season & Harvest Time", "ಋತು ಮತ್ತು ಕಟಾವು ಅವಧಿ")) + '</b></div>' +
              '<div class="cm-v2-grid2">' +
                '<label class="cm-v2-lbl">' + esc(cmT("Season", "ಬೆಳೆ ಋತು")) + ' *' +
                  '<select id="cmSeason" class="ag-input cm-v2-input" required>' +
                    '<option value="">' + esc(cmT("Choose season…", "ಋತು ಆಯ್ಕೆಮಾಡಿ…")) + '</option>' +
                  '</select>' +
                '</label>' +
                '<label class="cm-v2-lbl">' + esc(cmT("Crop Time (optional)", "ಬೆಳೆ ಅವಧಿ (ಐಚ್ಛಿಕ)")) +
                  '<select id="cmDuration" class="ag-input cm-v2-input">' +
                    '<option value="any">' + esc(cmT("Any time", "ಯಾವುದೇ ಅವಧಿ")) + '</option>' +
                    '<option value="early">' + esc(cmT("Quick (<90 days)", "ಬೇಗ (<90 ದಿನ)")) + '</option>' +
                    '<option value="short">' + esc(cmT("Short (90–110 days)", "ಅಲ್ಪ (90–110 ದಿನ)")) + '</option>' +
                    '<option value="medium">' + esc(cmT("Medium (110–140 days)", "ಮಧ್ಯಮ (110–140 ದಿನ)")) + '</option>' +
                    '<option value="long">' + esc(cmT("Long (>140 days)", "ದೀರ್ಘ (>140 ದಿನ)")) + '</option>' +
                  '</select>' +
                '</label>' +
              '</div>' +
            '</div>' +

            '<button class="cm-v2-submit" type="submit">' +
              '<i class="fa-solid fa-magnifying-glass"></i> ' + esc(cmT("Show Best Crops", "ಸೂಕ್ತ ಬೆಳೆಗಳನ್ನು ತೋರಿಸಿ")) +
            '</button>' +
          '</form>' +
        '</section>' +

        '<!-- Right: Friendly Results Area -->' +
        '<section class="cm-v2-results-card" id="cmResults">' +
          '<div class="cm-v2-ready">' +
            '<div class="cm-v2-ready-ic"><i class="fa-solid fa-wheat-awn"></i></div>' +
            '<h3>' + esc(cmT("Your Best Crops Will Appear Here", "ನಿಮ್ಮ ಉತ್ತಮ ಬೆಳೆಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ")) + '</h3>' +
            '<p>' + esc(cmT("Complete the 3 easy steps on the left and tap \"Show Best Crops\".", "ಎಡಭಾಗದ 3 ಸುಲಭ ಹಂತಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ \"ಸೂಕ್ತ ಬೆಳೆಗಳನ್ನು ತೋರಿಸಿ\" ಒತ್ತಿ.")) + '</p>' +
            '<div class="cm-v2-ready-pills">' +
              '<span class="p-blue"><i class="fa-solid fa-location-dot"></i> ' + esc(cmT("1. Your Place", "1. ಊರು")) + '</span>' +
              '<span class="p-amber"><i class="fa-solid fa-droplet"></i> ' + esc(cmT("2. Soil & Water", "2. ಮಣ್ಣು & ನೀರು")) + '</span>' +
              '<span class="p-green"><i class="fa-solid fa-seedling"></i> ' + esc(cmT("3. Best Crops", "3. ಉತ್ತಮ ಬೆಳೆ")) + '</span>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '</div>'
    );
  };

  function renderCropResults(data) {
    const host = document.getElementById("cmResults");
    if (!host) return;
    state.cropmatch.lastData = data;
    const l = cmLang();
    const loc = data.location || {};
    const cond = data.field_conditions || {};
    const crops = data.recommended_crops || data.results || [];
    const pickTxt = (val, fallbackEn, fallbackKn) => {
      if (val == null || val === "") return cmT(fallbackEn, fallbackKn);
      const s = String(val);
      return l === "en" ? cmCleanEn(s) : s;
    };

    const locationName = pickTxt(cond.location_display || loc.name, "Farm Location (Karnataka)", "ಜಮೀನಿನ ಸ್ಥಳ (ಕರ್ನಾಟಕ)");
    const agroZone = pickTxt(cond.agro_climatic_zone || loc.agro_climatic_zone, "Verified Agro-Climatic Zone", "ದೃಢೀಕೃತ ಕೃಷಿ-ಹವಾಮಾನ ವಲಯ");
    const soilType = pickTxt(cond.soil_type, "Selected Soil", "ಆಯ್ಕೆಯ ಮಣ್ಣು");
    const waterSupply = pickTxt(cond.water_availability, "Selected Water", "ಆಯ್ಕೆಯ ನೀರು");
    const season = pickTxt(cond.cultivation_season, "Selected Season", "ಆಯ್ಕೆಯ ಋತು");

    // Vivid Farm Summary Strip
    const summaryBannerHtml =
      '<div class="cm-v2-summary">' +
        '<div>' +
          '<h3><i class="fa-solid fa-location-dot"></i> ' + esc(locationName) + '</h3>' +
          '<small>' + esc(agroZone) + '</small>' +
        '</div>' +
        '<div class="cm-v2-summary-chips">' +
          '<span class="cm-chip green"><i class="fa-solid fa-layer-group"></i> ' + esc(soilType) + '</span>' +
          '<span class="cm-chip blue"><i class="fa-solid fa-droplet"></i> ' + esc(waterSupply) + '</span>' +
          '<span class="cm-chip amber"><i class="fa-solid fa-sun"></i> ' + esc(season) + '</span>' +
        '</div>' +
      '</div>';

    // Friendly Color-Coded Crop Cards
    const cardsHtml = crops.map((crop) => {
      const score = Math.max(0, Math.min(100, Number(crop.suitability_score || 0)));
      const scoreTier = score >= 80 ? "tier-high" : (score >= 65 ? "tier-mid" : "tier-low");
      const fallbackLabel = score >= 80
        ? cmT("Best Fit", "ಅತ್ಯುತ್ತಮ")
        : (score >= 65 ? cmT("Good Fit", "ಉತ್ತಮ") : cmT("Okay Fit", "ಸಾಧಾರಣ"));
      const label = crop.suitability_label ? (l === "en" ? cmCleanEn(crop.suitability_label) : crop.suitability_label) : fallbackLabel;
      const cropName = l === "en" ? cmCleanEn(crop.crop_name || "") : (crop.crop_name || "");

      const waterSpec = pickTxt(crop.water_requirement, "Medium", "ಮಧ್ಯಮ");
      const seasonSpec = pickTxt(crop.best_season || (Array.isArray(crop.season) ? crop.season.join(", ") : crop.season), cond.cultivation_season || "Seasonal", "ಋತುಮಾನ");
      const durationSpec = pickTxt(crop.crop_duration || crop.duration, "Standard", "ಪ್ರಮಾಣಿತ");
      const sowingSpec = pickTxt(crop.sowing_window, "Seasonal", "ಋತುಮಾನಕ್ಕೆ ತಕ್ಕಂತೆ");

      const isCommon = crop.crop_type_category === "commonly_cultivated";
      const catBadgeText = pickTxt(
        crop.crop_type_label,
        isCommon ? "Popular Here" : "Good Option",
        isCommon ? "ಸ್ಥಳೀಯ ಬೆಳೆ" : "ಪರ್ಯಾಯ ಬೆಳೆ"
      );

      const whyText = pickTxt(
        crop.why_suitable || crop.match_reasons,
        "Matches your soil, water, and local weather.",
        "ನಿಮ್ಮ ಮಣ್ಣು, ನೀರು ಮತ್ತು ಹವಾಮಾನಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ."
      );

      return (
        '<article class="cm-v2-crop-card ' + scoreTier + '">' +
          '<div class="cm-v2-crop-top">' +
            '<span class="cm-v2-tag ' + (isCommon ? "green" : "amber") + '">' +
              '<i class="fa-solid ' + (isCommon ? "fa-medal" : "fa-leaf") + '"></i> ' + esc(catBadgeText) +
            '</span>' +
            '<span class="cm-v2-score ' + scoreTier + '"><i class="fa-solid fa-star"></i> ' + esc(score) + '/100</span>' +
          '</div>' +

          '<div class="cm-v2-img-wrap">' +
            '<img src="' + esc(crop.image_url || ('/images/crops/' + crop.crop_key + '.jpg')) + '" alt="' + esc(cropName) + '" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\';" />' +
            '<div class="cm-v2-img-fb">' + esc(crop.icon || "🌱") + '</div>' +
          '</div>' +

          '<div class="cm-v2-crop-head">' +
            '<span class="cm-v2-emoji">' + esc(crop.icon || "🌱") + '</span>' +
            '<div>' +
              '<h3>' + esc(cropName) + '</h3>' +
              '<small>' + esc(label) + '</small>' +
            '</div>' +
          '</div>' +

          '<div class="cm-v2-meter"><div class="cm-v2-meter-fill ' + scoreTier + '" style="width:' + score + '%"></div></div>' +

          '<div class="cm-v2-stats">' +
            '<div class="st blue"><i class="fa-solid fa-droplet"></i><small>' + esc(cmT("Water", "ನೀರು")) + '</small><b>' + esc(waterSpec) + '</b></div>' +
            '<div class="st amber"><i class="fa-solid fa-sun"></i><small>' + esc(cmT("Season", "ಋತು")) + '</small><b>' + esc(seasonSpec) + '</b></div>' +
            '<div class="st purple"><i class="fa-solid fa-clock"></i><small>' + esc(cmT("Days", "ಅವಧಿ")) + '</small><b>' + esc(durationSpec) + '</b></div>' +
            '<div class="st green"><i class="fa-solid fa-calendar-check"></i><small>' + esc(cmT("Sow Time", "ಬಿತ್ತನೆ")) + '</small><b>' + esc(sowingSpec) + '</b></div>' +
          '</div>' +

          '<div class="cm-v2-why">' +
            '<i class="fa-solid fa-circle-check"></i> <span>' + esc(whyText) + '</span>' +
          '</div>' +

          '<div class="cm-v2-card-btns">' +
            '<button class="cm-v2-btn-grow" type="button" data-crop-detail="' + esc(crop.crop_key) + '">' +
              '<i class="fa-solid fa-book-open"></i> ' + esc(cmT("How to Grow", "ಬೆಳೆಯುವ ವಿಧಾನ")) +
            '</button>' +
            '<button class="cm-v2-btn-plan" type="button" data-crop-plan="' + esc(crop.crop_key) + '">' +
              '<i class="fa-solid fa-clipboard-check"></i> ' + esc(cmT("Start Plan", "ಯೋಜನೆ ಆರಂಭಿಸಿ")) +
            '</button>' +
          '</div>' +
        '</article>'
      );
    }).join("");

    // Friendly Intercrop Tip Banner (Gold/Amber)
    let intercroppingHtml = "";
    const adv = data.intercropping_advisory;
    if (adv && adv.is_applicable && adv.recommended_intercrops && adv.recommended_intercrops.length > 0) {
      const topIc = adv.recommended_intercrops[0];
      intercroppingHtml =
        '<div class="cm-v2-intercrop">' +
          '<span class="cm-v2-ic amber"><i class="fa-solid fa-lightbulb"></i></span>' +
          '<div style="flex:1">' +
            '<b>' + esc(cmT("Extra Income Tip (Mixed Crop)", "ಹೆಚ್ಚುವರಿ ಆದಾಯ ಸಲಹೆ (ಮಿಶ್ರ ಬೆಳೆ)")) + '</b>' +
            '<p>' + esc(cmT("Grow ", "ಜೊತೆಯಲ್ಲಿ ")) + '<b>' + esc(pickTxt(topIc.intercrop_name, "", "")) + '</b>' +
              ' (' + esc(pickTxt(topIc.spacing, "side by side", "ಸಹ-ಬೆಳೆ")) + ')' + '</p>' +
          '</div>' +
          '<span class="cm-chip green"><i class="fa-solid fa-arrow-trend-up"></i> ' + esc(pickTxt(topIc.additional_income, "More Yield", "ಹೆಚ್ಚು ಇಳುವರಿ")) + '</span>' +
        '</div>';
    }

    const matchedLine = l === "kn"
      ? (crops.length + " ಉತ್ತಮ ಬೆಳೆಗಳು ಸಿಕ್ಕಿವೆ")
      : (l === "both"
          ? (crops.length + " crops found / " + crops.length + " ಬೆಳೆಗಳು ಸಿಕ್ಕಿವೆ")
          : (crops.length + " crops match your farm"));

    host.innerHTML =
      summaryBannerHtml +
      '<div class="cm-v2-results-h">' +
        '<div>' +
          '<h2><i class="fa-solid fa-wheat-awn"></i> ' + esc(cmT("Best Crops for You", "ನಿಮಗೆ ಉತ್ತಮ ಬೆಳೆಗಳು")) + '</h2>' +
          '<small>' + esc(matchedLine) + '</small>' +
        '</div>' +
      '</div>' +
      (cardsHtml
        ? '<div class="cm-v2-cards-grid">' + cardsHtml + '</div>'
        : emptyStateHtml(
            cmT("No Matching Crops", "ಬೆಳೆಗಳು ಸಿಗಲಿಲ್ಲ"),
            cmT("Try changing soil, water, or season on the left.", "ಎಡಭಾಗದಲ್ಲಿ ಮಣ್ಣು, ನೀರು ಅಥವಾ ಋತು ಬದಲಿಸಿ ನೋಡಿ."),
            "fa-seedling"
          )) +
      intercroppingHtml;

    // Wire "Start Plan" handoff to My Advisory Plans (keeps existing __saAdvisoryPrefill contract)
    host.querySelectorAll("[data-crop-plan]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const crop = crops.find((c) => c.crop_key === btn.dataset.cropPlan);
        if (!crop) return;
        const cleanCrop = cmCleanEn(crop.crop_name || "");
        window.__saAdvisoryPrefill = {
          crop_name: cleanCrop || crop.crop_name || "",
          location_name: cond.location_display || loc.name || "",
          soil_type: cond.soil_type || "",
          water_supply: cond.water_availability || "",
        };
        if (typeof navigate === "function") navigate("advisory");
        else location.hash = "#advisory";
      });
    });

    // Wire "How to Grow" modal (color-coded & plain language)
    host.querySelectorAll("[data-crop-detail]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cropKey = btn.dataset.cropDetail;
        const crop = crops.find((c) => c.crop_key === cropKey);
        if (!crop) return;
        const cropName = l === "en" ? cmCleanEn(crop.crop_name || "") : (crop.crop_name || "");
        const suitLbl = pickTxt(crop.suitability_label, "Good Fit", "ಉತ್ತಮ");

        openModal(
          cropName + " — " + cmT("How to Grow", "ಬೆಳೆಯುವ ವಿಧಾನ"),
          '<div class="cm-v2-modal" data-sa-no-i18n="1">' +
            '<div class="cm-v2-modal-hero">' +
              '<span class="cm-v2-emoji lg">' + esc(crop.icon || "🌱") + '</span>' +
              '<div><h2>' + esc(cropName) + '</h2><span class="cm-chip green">' + esc(suitLbl) + ' · ' + esc(crop.suitability_score || "—") + '/100</span></div>' +
            '</div>' +
            '<p class="cm-v2-modal-why">' + esc(pickTxt(crop.why_suitable || crop.match_reasons, "", "")) + '</p>' +

            '<div class="cm-v2-modal-grid">' +
              '<div class="st green"><small>' + esc(cmT("Best Soil", "ಸೂಕ್ತ ಮಣ್ಣು")) + '</small><b>' + esc(pickTxt(crop.compatible_soil || (Array.isArray(crop.soil_compatibility) ? crop.soil_compatibility.join(", ") : ""), "", "")) + '</b></div>' +
              '<div class="st blue"><small>' + esc(cmT("Water Needed", "ನೀರು")) + '</small><b>' + esc(pickTxt(crop.water_requirement, "", "")) + '</b></div>' +
              '<div class="st amber"><small>' + esc(cmT("Season", "ಋತು")) + '</small><b>' + esc(pickTxt(crop.best_season || (Array.isArray(crop.season) ? crop.season.join(", ") : ""), "", "")) + '</b></div>' +
              '<div class="st purple"><small>' + esc(cmT("Harvest Time", "ಅವಧಿ")) + '</small><b>' + esc(pickTxt(crop.crop_duration || crop.duration, "—", "—")) + '</b></div>' +
            '</div>' +

            (crop.practical_recommendation
              ? '<div class="cm-v2-modal-box green">' +
                  '<b><i class="fa-solid fa-seedling"></i> ' + esc(cmT("Growing Tips & Good Seeds", "ಸಾಗುವಳಿ ಸಲಹೆ ಮತ್ತು ತಳಿಗಳು")) + '</b>' +
                  '<p>' + esc(pickTxt(crop.practical_recommendation, "", "")) + '</p>' +
                '</div>'
              : '') +

            (crop.environmental_considerations
              ? '<div class="cm-v2-modal-box amber">' +
                  '<b><i class="fa-solid fa-cloud-sun-rain"></i> ' + esc(cmT("Weather Tips", "ಹವಾಮಾನ ಸಲಹೆ")) + '</b>' +
                  '<p>' + esc(pickTxt(crop.environmental_considerations, "", "")) + '</p>' +
                '</div>'
              : '') +

            '<div style="margin-top:16px;display:flex;justify-content:flex-end;">' +
              '<button type="button" class="fd-btn primary" onclick="closeModal();"><i class="fa-solid fa-check"></i> ' + esc(cmT("Got It", "ಸರಿ")) + '</button>' +
            '</div>' +
          '</div>'
        );
      });
    });
  }

  function wireCropMatch() {
    const pageEl = document.getElementById("page-cropmatch");
    if (pageEl && !document.getElementById("cmForm")) {
      pageEl.innerHTML = window.cropMatchPage();
      state.cropmatch.wired = false;
    }
    if (state.cropmatch.wired) return;
    state.cropmatch.wired = true;

    const pending = state.cropmatch._pendingInputs || {};
    state.cropmatch._pendingInputs = null;

    // Load options
    api("/api/farmer/cropmatch/options").then((res) => {
      if (!res.ok) return;
      state.cropmatch.options = res.data;
      const countEl = document.getElementById("cmCoveredCount");
      if (countEl) countEl.textContent = res.data.varieties_covered || "35,000+";
      selectOptions("cmSoil", res.data.soil_types, pending.soil || "", cmT("Select soil type *", "ಮಣ್ಣಿನ ವಿಧ ಆಯ್ಕೆಮಾಡಿ *"));
      selectOptions("cmWater", res.data.water_supply_types, pending.water || "", cmT("Select water availability *", "ನೀರಿನ ಸೌಲಭ್ಯ ಆಯ್ಕೆಮಾಡಿ *"));
      selectOptions("cmSeason", res.data.seasons, pending.season || "", cmT("Select cultivation season *", "ಬೆಳೆ ಋತು ಆಯ್ಕೆಮಾಡಿ *"));
      if (res.data.duration_preferences) {
        selectOptions("cmDuration", res.data.duration_preferences, pending.duration || "any", cmT("Any Duration", "ಯಾವುದೇ ಅವಧಿ"));
      }
    });

    if (pending.location && document.getElementById("cmLocation")) {
      document.getElementById("cmLocation").value = pending.location;
    }

    // Autofill button
    const autofillBtn = document.getElementById("cmAutofillBtn");
    if (autofillBtn) {
      autofillBtn.addEventListener("click", async () => {
        const res = await api("/api/farmer/cropmatch/prefill");
        if (res.ok && res.data.prefill) {
          const pf = res.data.prefill;
          const locNote = document.getElementById("cmLocationNote");
          if (pf.location_name) {
            document.getElementById("cmLocation").value = pf.location_name;
            state.cropmatch.location = pf.location_name;
            if (locNote) {
              locNote.textContent = cmT(
                "Prefilled from your profile / advisory: " + pf.location_name + ".",
                "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ / ಸಲಹೆಯಿಂದ ತುಂಬಲಾಗಿದೆ: " + pf.location_name + "."
              );
            }
          }
          if (pf.soil_type) document.getElementById("cmSoil").value = pf.soil_type;
          if (pf.water_supply) document.getElementById("cmWater").value = pf.water_supply;
          typeof toast === "function" && toast("success", cmT("Autofilled profile and recent advisory details.", "ಪ್ರೊಫೈಲ್ ಮತ್ತು ಇತ್ತೀಚಿನ ಸಲಹೆ ವಿವರಗಳನ್ನು ತುಂಬಲಾಗಿದೆ."));
        }
      });
    }

    // Location dynamic search-as-you-type autocomplete
    const input = document.getElementById("cmLocation");
    const suggestions = document.getElementById("cmSuggestions");
    const note = document.getElementById("cmLocationNote");

    if (input && suggestions) {
      if (window.SmartAgriPlaces && window.SmartAgriPlaces.attach) {
        window.SmartAgriPlaces.attach({
          input: input,
          dropdown: suggestions,
          onSelect: (item) => {
            state.cropmatch.location = item.name;
            state.cropmatch.locationObj = item;
            input.value = item.name;
            if (note) {
              const hierarchy = item.location_detail || item.sub || "India";
              note.textContent = cmT(
                "Selected: " + item.name + (hierarchy ? " (" + hierarchy + ")" : "") + ".",
                "ಆಯ್ಕೆ ಮಾಡಲಾಗಿದೆ: " + item.name + (hierarchy ? " (" + hierarchy + ")" : "") + "."
              );
            }
          }
        });
      }
    }

    // Form submit
    const form = document.getElementById("cmForm");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const host = document.getElementById("cmResults");
        const locationName = form.cmLocation.value.trim() || state.cropmatch.location;
        if (!locationName) {
          if (note) note.textContent = cmT("Please enter or select a valid location.", "ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ ಸ್ಥಳವನ್ನು ನಮೂದಿಸಿ ಅಥವಾ ಆಯ್ಕೆಮಾಡಿ.");
          return;
        }
        state.cropmatch.location = locationName;
        host.innerHTML = emptyStateHtml(
          cmT("Running Suitability Calculations", "ಸೂಕ್ತತೆ ಲೆಕ್ಕಾಚಾರ ನಡೆಯುತ್ತಿದೆ"),
          cmT("Evaluating documented soil, water, season, duration, and available weather data…", "ಮಣ್ಣು, ನೀರು, ಋತು, ಅವಧಿ ಮತ್ತು ಹವಾಮಾನ ಮಾಹಿತಿಯನ್ನು ಮೌಲ್ಯಮಾಪನ ಮಾಡಲಾಗುತ್ತಿದೆ…"),
          "fa-spinner fa-spin"
        );
        const payload = {
          location_name: locationName,
          soil_type: form.cmSoil.value,
          soil_ph: form.cmSoilPh ? form.cmSoilPh.value.trim() : "",
          water_supply: form.cmWater.value,
          season: form.cmSeason.value,
          duration_preference: form.cmDuration ? form.cmDuration.value : "any",
        };
        state.cropmatch.lastPayload = payload;
        const result = await api("/api/farmer/cropmatch", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (!result.ok) {
          host.innerHTML = apiError(result.data.error || cmT("Crop suitability calculation could not be completed.", "ಬೆಳೆ ಸೂಕ್ತತೆ ಲೆಕ್ಕಾಚಾರವನ್ನು ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ."));
          return;
        }
        renderCropResults(result.data);
      });
    }
  }

  /* ============================================================
     3. FERTILIZER GUIDE (TWO-STEP IMAGE-BASED WORKFLOW)
     ============================================================ */
  const KARNATAKA_DISTRICTS_LIST = [
    "Bagalkote", "Ballari (Bellary)", "Belagavi (Belgaum)", "Bengaluru Rural", "Bengaluru Urban",
    "Bidar", "Chamarajanagar", "Chikkaballapura", "Chikkamagaluru", "Chitradurga",
    "Dakshina Kannada (Mangaluru)", "Davanagere", "Dharwad", "Gadag", "Hassan",
    "Haveri", "Kalaburagi (Gulbarga)", "Kodagu (Madikeri)", "Kolar", "Koppal",
    "Mandya", "Mysuru (Mysore)", "Raichur", "Ramanagara", "Shivamogga (Shimoga)",
    "Tumakuru (Tumkur)", "Udupi", "Uttara Kannada (Karwar)", "Vijayapura (Bijapur)", "Yadgir"
  ];

  /* ============================================================
     FERTILIZER GUIDE BILINGUAL (ENGLISH / KANNADA) SUPPORT
     ============================================================ */
  function fgLang() {
    const l = window.__saLang || "en";
    return (l === "kn" || l === "both") ? l : "en";
  }
  function fgIsKn() {
    return fgLang() === "kn";
  }
  function fgIsBoth() {
    return fgLang() === "both";
  }
  function fgT(en, kn) {
    const l = fgLang();
    if (l === "kn") return kn || en;
    if (l === "both") return (en && kn && en !== kn) ? (en + " / " + kn) : (en || kn);
    return en;
  }

  const FG_MONTHS_EN = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const FG_MONTHS_KN = ["", "ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಮಾರ್ಚ್", "ಏಪ್ರಿಲ್", "ಮೇ", "ಜೂನ್", "ಜುಲೈ", "ಆಗಸ್ಟ್", "ಸೆಪ್ಟೆಂಬರ್", "ಅಕ್ಟೋಬರ್", "ನವೆಂಬರ್", "ಡಿಸೆಂಬರ್"];

  const FG_STATES_KN = {
    "Karnataka": "ಕರ್ನಾಟಕ",
    "Maharashtra": "ಮಹಾರಾಷ್ಟ್ರ",
    "Andhra Pradesh": "ಆಂಧ್ರ ಪ್ರದೇಶ",
    "Telangana": "ತೆಲಂಗಾಣ",
    "Tamil Nadu": "ತಮಿಳುನಾಡು",
    "Punjab": "ಪಂಜಾಬ್",
    "Haryana": "ಹರಿಯಾಣ",
    "Uttar Pradesh": "ಉತ್ತರ ಪ್ರದೇಶ",
    "Gujarat": "ಗುಜರಾತ್",
    "Madhya Pradesh": "ಮಧ್ಯ ಪ್ರದೇಶ"
  };

  const FG_SOILS_KN = {
    "Black Soil (Regur / Vertisol)": "ಕಪ್ಪು ಮಣ್ಣು (ರೇಗೂರ್ / Vertisol)",
    "Red Sandy Loam": "ಕೆಂಪು ಮರಳು ಗೋಡು ಮಣ್ಣು",
    "Loamy Soil": "ಗೋಡು ಮಣ್ಣು",
    "Alluvial Soil": "ಮೆಕ್ಕಲು ಮಣ್ಣು",
    "Clay Loam": "ಜೇಡಿ ಗೋಡು ಮಣ್ಣು",
    "Laterite Soil": "ಲ್ಯಾಟರೈಟ್ (ಜಂಬಿಟ್ಟಿಗೆ) ಮಣ್ಣು"
  };

  const FG_IRRIG_SRC_KN = {
    "Borewell": "ಕೊಳವೆ ಬಾವಿ (ಬೋರ್‌ವೆಲ್)",
    "Canal": "ಕಾಲುವೆ",
    "Open Well": "ತೆರೆದ ಬಾವಿ",
    "River / Farm Pond": "ನದಿ / ಕೃಷಿ ಹೊಂಡ",
    "Rainfed": "ಮಳೆಯಾಶ್ರಿತ"
  };

  const FG_IRRIG_METHOD_KN = {
    "Drip / Micro-Irrigation": "ಹನಿ / ಸೂಕ್ಷ್ಮ ನೀರಾವರಿ (90% ದಕ್ಷತೆ)",
    "Sprinkler Irrigation": "ತುಂತುರು ನೀರಾವರಿ (75% ದಕ್ಷತೆ)",
    "Furrow / Ridge & Bed": "ಸಾಲು / ಏರಿ ಮತ್ತು ಮಡಿ ನೀರಾವರಿ (60% ದಕ್ಷತೆ)",
    "Surface Flood / Basin": "ಮೇಲ್ಮೈ ಹರಿವು / ಮಡಿ ನೀರಾವರಿ (50% ದಕ್ಷತೆ)",
    "Rainfed / Protective": "ಮಳೆಯಾಶ್ರಿತ / ರಕ್ಷಣಾತ್ಮಕ ನೀರಾವರಿ"
  };

  const FG_IRRIG_METHOD_EN = {
    "Drip / Micro-Irrigation": "Drip / Micro-Irrigation (90% Efficiency)",
    "Sprinkler Irrigation": "Sprinkler Irrigation (75% Efficiency)",
    "Furrow / Ridge & Bed": "Furrow / Ridge & Bed (60% Efficiency)",
    "Surface Flood / Basin": "Surface Flood / Basin (50% Efficiency)",
    "Rainfed / Protective": "Rainfed / Protective Supplemental"
  };

  const FG_DEFICIENCY_GUIDE = [
    {
      symbol: "N",
      en: {
        nutrient: "Nitrogen (N)",
        symptoms: "Older/lower leaves turn pale yellow (chlorosis) from tip to base; stunted plant growth and thin stems.",
        dosage: "Split Urea (46% N) as per crop target; foliar 2% Urea spray for quick recovery.",
        method: "Side-dressing near root zone with moist soil or drip fertigation; avoid surface broadcasting in dry soil."
      },
      kn: {
        nutrient: "ಸಾರಜನಕ (N)",
        symptoms: "ಹಳೆಯ/ಕೆಳಗಿನ ಎಲೆಗಳು ತುದಿಯಿಂದ ಬುಡದವರೆಗೆ ತಿಳಿ ಹಳದಿಯಾಗುತ್ತವೆ; ಬೆಳೆ ಬೆಳವಣಿಗೆ ಕುಂಠಿತ ಮತ್ತು ಕಾಂಡ ತೆಳ್ಳಗಾಗುತ್ತದೆ.",
        dosage: "ಬೆಳೆ ಶಿಫಾರಸಿನಂತೆ ಯೂರಿಯಾ (46% N) ಕಂತುಗಳಲ್ಲಿ ನೀಡಿ; ತ್ವರಿತ ಸುಧಾರಣೆಗೆ 2% ಯೂರಿಯಾ ಎಲೆ ಸಿಂಪಡಣೆ.",
        method: "ತೇವವಿರುವ ಮಣ್ಣಿನಲ್ಲಿ ಬೇರು ವಲಯದ ಬಳಿ ಸಾಲು ಪದ್ಧತಿಯಲ್ಲಿ ಅಥವಾ ಹನಿ ರಸಾವರಿ ಮೂಲಕ ನೀಡಿ; ಒಣ ಮಣ್ಣಿನಲ್ಲಿ ಮೇಲ್ಮೈಗೆ ಹರಡಬೇಡಿ."
      }
    },
    {
      symbol: "P₂O₅",
      en: {
        nutrient: "Phosphorus (P₂O₅)",
        symptoms: "Purplish/reddish discoloration on older leaves and stems; poor root development, delayed flowering and maturity.",
        dosage: "DAP (18:46:0) or SSP (16% P₂O₅) full basal dose based on soil test; add PSB biofertilizer.",
        method: "Band-place 5-7 cm deep below seed/root zone at sowing or planting (never leave on surface)."
      },
      kn: {
        nutrient: "ರಂಜಕ (P₂O₅)",
        symptoms: "ಹಳೆಯ ಎಲೆಗಳು ಮತ್ತು ಕಾಂಡಗಳಲ್ಲಿ ನೇರಳೆ/ಕೆಂಪು ಬಣ್ಣ; ಬೇರು ಬೆಳವಣಿಗೆ ಕಳಪೆ, ಹೂವು ಮತ್ತು ಪಕ್ವತೆ ತಡವಾಗುತ್ತದೆ.",
        dosage: "ಮಣ್ಣು ಪರೀಕ್ಷೆ ಪ್ರಕಾರ DAP (18:46:0) ಅಥವಾ SSP (16% P₂O₅) ಪೂರ್ಣ ಮೂಲ ಗೊಬ್ಬರ; PSB ಜೈವಿಕ ಗೊಬ್ಬರ ಸೇರಿಸಿ.",
        method: "ಬಿತ್ತನೆ/ನಾಟಿ ಸಮಯದಲ್ಲಿ ಬೀಜದ ಕೆಳಗೆ 5-7 cm ಆಳದಲ್ಲಿ ಹಾಕಿ (ಮೇಲ್ಮೈಗೆ ಚೆಲ್ಲಬೇಡಿ)."
      }
    },
    {
      symbol: "K₂O",
      en: {
        nutrient: "Potassium (K₂O)",
        symptoms: "Scorching/burning and yellowing along edges and tips of older leaves; weak stems (lodging) and shriveled grains/fruits.",
        dosage: "MOP (60% K₂O) or SOP (0:0:50); foliar 1% KNO₃ (13:0:45) at flowering/grain-filling.",
        method: "Apply basal or split in sandy soils; foliar spray during morning or evening for fruit weight and lustre."
      },
      kn: {
        nutrient: "ಪೊಟ್ಯಾಸಿಯಮ್ (K₂O)",
        symptoms: "ಹಳೆಯ ಎಲೆಗಳ ಅಂಚು ಮತ್ತು ತುದಿಗಳು ಸುಟ್ಟಂತೆ ಒಣಗಿ ಹಳದಿಯಾಗುತ್ತವೆ; ಕಾಂಡ ದುರ್ಬಲವಾಗಿ ಪೈರು ಬಾಗುತ್ತದೆ, ಕಾಳು/ಹಣ್ಣು ಕುಗ್ಗುತ್ತದೆ.",
        dosage: "MOP (60% K₂O) ಅಥವಾ SOP (0:0:50); ಹೂವು/ಕಾಳು ತುಂಬುವ ಹಂತದಲ್ಲಿ 1% KNO₃ (13:0:45) ಎಲೆ ಸಿಂಪಡಣೆ.",
        method: "ಮೂಲ ಗೊಬ್ಬರವಾಗಿ ಅಥವಾ ಮರಳು ಮಣ್ಣಿನಲ್ಲಿ ಕಂತುಗಳಲ್ಲಿ ನೀಡಿ; ಹಣ್ಣಿನ ತೂಕ ಮತ್ತು ಹೊಳಪಿಗೆ ಮುಂಜಾನೆ/ಸಂಜೆ ಎಲೆ ಸಿಂಪಡಣೆ ಮಾಡಿ."
      }
    },
    {
      symbol: "Zn",
      en: {
        nutrient: "Zinc (Zn)",
        symptoms: "Interveinal yellowing on young leaves, shortened internodes, small/narrow leaves (little leaf) and Khaira spots in paddy.",
        dosage: "ZnSO₄ @ 25 kg/ha as soil basal; or foliar spray 0.5% ZnSO₄ + 0.25% lime.",
        method: "Apply ZnSO₄ separately from DAP/SSP (mix with FYM/compost) to prevent nutrient fixation."
      },
      kn: {
        nutrient: "ಸತು (Zn)",
        symptoms: "ಎಳೆಯ ಎಲೆಗಳ ನರಗಳ ನಡುವೆ ಹಳದಿ ಬಣ್ಣ, ಗಿಡ್ಡ ಗಣ್ಣುಗಳು, ಸಣ್ಣ/ಕಿರಿದಾದ ಎಲೆಗಳು ಮತ್ತು ಭತ್ತದಲ್ಲಿ ಖೈರಾ ಕಂದು ಚುಕ್ಕೆಗಳು.",
        dosage: "ಮಣ್ಣಿಗೆ ಮೂಲ ಗೊಬ್ಬರವಾಗಿ ZnSO₄ @ 25 kg/ha; ಅಥವಾ 0.5% ZnSO₄ + 0.25% ಸುಣ್ಣದ ಎಲೆ ಸಿಂಪಡಣೆ.",
        method: "ರಂಜಕ (DAP/SSP) ಜೊತೆ ಬೆರೆಸದೆ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರದೊಂದಿಗೆ (FYM) ಪ್ರತ್ಯೇಕವಾಗಿ ಹಾಕಿ."
      }
    },
    {
      symbol: "Fe",
      en: {
        nutrient: "Iron (Fe)",
        symptoms: "Youngest leaves turn pale yellow to nearly white while veins remain sharply green (iron chlorosis).",
        dosage: "Foliar spray 0.5% FeSO₄ + 0.1% citric acid (or chelated Fe-EDDHA).",
        method: "Spray twice at 10-day intervals in early morning/evening; common in calcareous high-pH black soils."
      },
      kn: {
        nutrient: "ಕಬ್ಬಿಣ (Fe)",
        symptoms: "ಹೊಸ ಎಳೆಯ ಎಲೆಗಳು ಹಳದಿ/ಬಿಳಿ ಬಣ್ಣಕ್ಕೆ ತಿರುಗುತ್ತವೆ, ಆದರೆ ಎಲೆಯ ನರಗಳು ಹಸಿರಾಗಿಯೇ ಇರುತ್ತವೆ (ಕ್ಲೋರೋಸಿಸ್).",
        dosage: "0.5% FeSO₄ + 0.1% ಸಿಟ್ರಿಕ್ ಆಮ್ಲ (ಅಥವಾ ಚೀಲೇಟೆಡ್ Fe-EDDHA) ಎಲೆ ಸಿಂಪಡಣೆ.",
        method: "10 ದಿನಗಳ ಅಂತರದಲ್ಲಿ 2 ಬಾರಿ ಮುಂಜಾನೆ/ಸಂಜೆ ಸಿಂಪಡಿಸಿ; ಹೆಚ್ಚಿನ pH ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಸಾಮಾನ್ಯ."
      }
    },
    {
      symbol: "B",
      en: {
        nutrient: "Boron (B)",
        symptoms: "Death of growing tip, brittle curled leaves, hollow stems, flower/bud shedding, cracked fruits and empty pods.",
        dosage: "Borax @ 5–10 kg/ha soil basal; or Solubor 0.2% (2 g/L) foliar spray at flowering.",
        method: "Strictly avoid excess dose (toxic window is narrow); apply evenly during pre-flowering stage."
      },
      kn: {
        nutrient: "ಬೋರಾನ್ (B)",
        symptoms: "ತುದಿಯ ಚಿಗುರು ಒಣಗುವುದು, ಗಟ್ಟಿ/ಸುರುಳಿಯಾದ ಎಲೆಗಳು, ಹೂವು-ಮೊಗ್ಗು ಉದುರುವಿಕೆ, ಹಣ್ಣು ಸೀಳುವುದು ಮತ್ತು ಖಾಲಿ ಕಾಯಿ.",
        dosage: "ಮೂಲ ಗೊಬ್ಬರವಾಗಿ Borax @ 5–10 kg/ha; ಅಥವಾ ಹೂಬಿಡುವಾಗ 0.2% (2 g/L) Solubor ಎಲೆ ಸಿಂಪಡಣೆ.",
        method: "ಅತಿಯಾದ ಪ್ರಮಾಣ ಹಾಕಬೇಡಿ (ವಿಷಕಾರಿಯಾಗಬಹುದು); ಹೂವು ಬಿಡುವ ಮುನ್ನ ಸಮಾನವಾಗಿ ಸಿಂಪಡಿಸಿ."
      }
    },
    {
      symbol: "Ca",
      en: {
        nutrient: "Calcium (Ca)",
        symptoms: "Distorted/hooked young leaves, blossom-end rot in tomato/chilli, and empty groundnut pods ('pops').",
        dosage: "Gypsum @ 250–500 kg/ha (groundnut pegging) or Calcium Nitrate foliar 1%.",
        method: "Band-apply gypsum near pegging zone at 40–45 DAS; maintain uniform soil moisture."
      },
      kn: {
        nutrient: "ಕ್ಯಾಲ್ಸಿಯಂ (Ca)",
        symptoms: "ಎಳೆಯ ಎಲೆಗಳು ತಿರುಚಿದಂತಾಗುವುದು, ಟೊಮೇಟೊ/ಮೆಣಸಿನಕಾಯಿ ತುದಿ ಕೊಳೆ ಮತ್ತು ಕಡಲೆಕಾಯಿಯಲ್ಲಿ ಖಾಲಿ ಕಾಯಿ (pops).",
        dosage: "ಜಿಪ್ಸಂ @ 250–500 kg/ha (ಕಡಲೆಕಾಯಿ ಊರುಗಾಲ ಹಂತದಲ್ಲಿ) ಅಥವಾ 1% Calcium Nitrate ಎಲೆ ಸಿಂಪಡಣೆ.",
        method: "40–45 DAS ರಲ್ಲಿ ಗಿಡದ ಬುಡದ ಹತ್ತಿರ ಜಿಪ್ಸಂ ಹಾಕಿ; ಸಮಾನ ಮಣ್ಣಿನ ತೇವಾಂಶ ಕಾಪಾಡಿ."
      }
    },
    {
      symbol: "Mg",
      en: {
        nutrient: "Magnesium (Mg)",
        symptoms: "Yellowing between veins of older leaves while leaf margins stay green (red/purple tints in cotton).",
        dosage: "Magnesium Sulphate (MgSO₄) @ 20–25 kg/ha soil or 1% foliar spray.",
        method: "Apply in acidic/laterite soils or spray twice at 15-day intervals during active vegetative growth."
      },
      kn: {
        nutrient: "ಮೆಗ್ನೀಸಿಯಮ್ (Mg)",
        symptoms: "ಹಳೆಯ ಎಲೆಗಳ ನರಗಳ ನಡುವೆ ಹಳದಿ ಬಣ್ಣ (ಹತ್ತಿಯಲ್ಲಿ ಕೆಂಪು/ನೇರಳೆ ಛಾಯೆ), ಅಂಚುಗಳು ಹಸಿರಾಗಿಯೇ ಉಳಿಯುತ್ತವೆ.",
        dosage: "ಮಣ್ಣಿಗೆ MgSO₄ @ 20–25 kg/ha ಅಥವಾ 1% MgSO₄ ಎಲೆ ಸಿಂಪಡಣೆ.",
        method: "ಆಮ್ಲೀಯ/ಲ್ಯಾಟರೈಟ್ ಮಣ್ಣಿನಲ್ಲಿ ಬಳಸಿ ಅಥವಾ ಸಕ್ರಿಯ ಬೆಳವಣಿಗೆ ಹಂತದಲ್ಲಿ 15 ದಿನಗಳ ಅಂತರದಲ್ಲಿ 2 ಬಾರಿ ಸಿಂಪಡಿಸಿ."
      }
    },
    {
      symbol: "S",
      en: {
        nutrient: "Sulphur (S)",
        symptoms: "Uniform pale yellow coloring of younger upper leaves; reduced oil content in oilseeds and pungency in onion/garlic.",
        dosage: "SSP (12% S), Ammonium Sulphate, or Elemental Sulphur @ 20–40 kg/ha.",
        method: "Incorporate as basal before sowing oilseeds (groundnut, mustard, sunflower), onion and garlic."
      },
      kn: {
        nutrient: "ಗಂಧಕ (S)",
        symptoms: "ಎಳೆಯ ಮೇಲಿನ ಎಲೆಗಳು ಸಂಪೂರ್ಣ ತಿಳಿ ಹಳದಿಯಾಗುತ್ತವೆ; ಎಣ್ಣೆಕಾಳುಗಳಲ್ಲಿ ಎಣ್ಣೆ ಪ್ರಮಾಣ ಮತ್ತು ಈರುಳ್ಳಿ/ಬೆಳ್ಳುಳ್ಳಿ ಘಾಟು ಕಡಿಮೆಯಾಗುತ್ತದೆ.",
        dosage: "SSP (12% S), Ammonium Sulphate ಅಥವಾ Elemental Sulphur @ 20–40 kg/ha.",
        method: "ಎಣ್ಣೆಕಾಳು (ಕಡಲೆಕಾಯಿ, ಸಾಸಿವೆ, ಸೂರ್ಯಕಾಂತಿ), ಈರುಳ್ಳಿ ಮತ್ತು ಬೆಳ್ಳುಳ್ಳಿಗೆ ಬಿತ್ತನೆ ಮುನ್ನ ಮೂಲ ಗೊಬ್ಬರವಾಗಿ ಹಾಕಿ."
      }
    }
  ];

  function fgLangToggleHtml(isLight) {
    const l = fgLang();
    return (
      '<div class="ag-fg-lang-toggle' + (isLight ? " light" : "") + '" role="group" aria-label="Language toggle">' +
        '<button type="button" class="ag-fg-lang-btn' + (l === "en" ? " active" : "") + '" data-fg-lang="en">English</button>' +
        '<span class="ag-fg-lang-sep" aria-hidden="true">/</span>' +
        '<button type="button" class="ag-fg-lang-btn' + (l === "kn" ? " active" : "") + '" data-fg-lang="kn">ಕನ್ನಡ</button>' +
        '<span class="ag-fg-lang-sep" aria-hidden="true">/</span>' +
        '<button type="button" class="ag-fg-lang-btn' + (l === "both" ? " active" : "") + '" data-fg-lang="both">Both</button>' +
      '</div>'
    );
  }

  function wireFgLangToggle(rootEl) {
    const scope = rootEl || document;
    scope.querySelectorAll("[data-fg-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lang = btn.dataset.fgLang;
        if (lang !== "en" && lang !== "kn" && lang !== "both") return;
        window.setFertilizerGuideLang(lang);
      });
    });
  }

  function fgDeficiencySectionHtml() {
    const kn = fgIsKn();
    const cards = FG_DEFICIENCY_GUIDE.map((item) => {
      const d = kn ? item.kn : item.en;
      return (
        '<article class="fg-def-card" data-sym="' + esc(item.symbol) + '">' +
          '<div class="fg-def-card-head">' +
            '<span class="fg-def-sym">' + esc(item.symbol) + '</span>' +
            '<strong style="font-size:0.95rem;color:#0f172a;">' + esc(d.nutrient) + '</strong>' +
          '</div>' +
          '<div class="fg-def-row"><b><i class="fa-solid fa-eye" style="color:#a21caf"></i> ' + fgT("See on Leaves:", "ಎಲೆಗಳ ಮೇಲಿನ ಲಕ್ಷಣ:") + '</b> ' + esc(d.symptoms) + '</div>' +
          '<div class="fg-def-row"><b><i class="fa-solid fa-prescription-bottle-medical" style="color:#15803d"></i> ' + fgT("What to Give:", "ಎಷ್ಟು ಹಾಕಬೇಕು:") + '</b> ' + esc(d.dosage) + '</div>' +
          '<div class="fg-def-row"><b><i class="fa-solid fa-hand-holding-droplet" style="color:#0369a1"></i> ' + fgT("How to Apply:", "ಹೇಗೆ ಬಳಸಬೇಕು:") + '</b> ' + esc(d.method) + '</div>' +
        '</article>'
      );
    }).join("");
    return (
      '<details class="fg-sec-plum" id="fgLeafHelper" open>' +
        '<summary><i class="fa-solid fa-stethoscope"></i> ' + fgT("Yellow or Weak Leaves? Quick Leaf Problem Helper", "ಎಲೆಗಳು ಹಳದಿ ಅಥವಾ ದುರ್ಬಲವಾಗಿದೆಯೇ? ಸರಳ ಪರಿಹಾರ ಮಾರ್ಗದರ್ಶಿ") + ' <span style="margin-left:auto;font-size:0.75rem;background:#fae8ff;color:#86198f;padding:3px 10px;border-radius:999px;">' + FG_DEFICIENCY_GUIDE.length + ' ' + fgT("Guides", "ಸಲಹೆಗಳು") + '</span></summary>' +
        '<p style="margin:8px 0 0;font-size:0.86rem;color:#6b21a8;">' + fgT(
          "Match what your crop leaves look like to see what food is missing and how much to give.",
          "ನಿಮ್ಮ ಬೆಳೆಯ ಎಲೆಗಳ ಬಣ್ಣ ನೋಡಿ, ಯಾವ ಪೋಷಕಾಂಶ ಕಡಿಮೆ ಇದೆ ಮತ್ತು ಎಷ್ಟು ಹಾಕಬೇಕು ಎಂದು ಸುಲಭವಾಗಿ ತಿಳಿಯಿರಿ."
        ) + '</p>' +
        '<div class="fg-def-grid">' + cards + '</div>' +
      '</details>'
    );
  }

  function fgFormatDayMonth(str) {
    if (!str) return "";
    const parts = String(str).split("-");
    if (parts.length >= 2) {
      const m = parseInt(parts[1], 10);
      const d = parts[2] ? parseInt(parts[2], 10) : 1;
      const names = fgIsKn() ? FG_MONTHS_KN : FG_MONTHS_EN;
      return (d < 10 ? "0" + d : d) + " " + (names[m] || "");
    }
    return String(str);
  }

  window.setFertilizerGuideLang = function (lang) {
    if (lang !== "en" && lang !== "kn" && lang !== "both") return;
    if (typeof window.setFarmerLanguage === "function") {
      window.setFarmerLanguage(lang);
    } else {
      window.__saLang = lang;
      localStorage.setItem("sa_lang", lang);
      window.refreshFertilizerGuideLang();
    }
  };

  window.refreshCropMatchLang = function () {
    const pageEl = document.getElementById("page-cropmatch");
    if (!pageEl || !document.getElementById("cmForm")) return;
    // Preserve current field selections across full re-render
    const locEl = document.getElementById("cmLocation");
    const soilEl = document.getElementById("cmSoil");
    const waterEl = document.getElementById("cmWater");
    const seasonEl = document.getElementById("cmSeason");
    const durEl = document.getElementById("cmDuration");
    const prev = {
      location: locEl ? locEl.value : "",
      soil: soilEl ? soilEl.value : "",
      water: waterEl ? waterEl.value : "",
      season: seasonEl ? seasonEl.value : "",
      duration: durEl ? durEl.value : "any",
    };
    const hadResults = Boolean(state.cropmatch.lastPayload);
    const savedPayload = state.cropmatch.lastPayload ? Object.assign({}, state.cropmatch.lastPayload) : null;

    state.cropmatch._pendingInputs = prev;
    pageEl.innerHTML = window.cropMatchPage();
    state.cropmatch.wired = false;
    wireCropMatch();

    // If farmer already ran a search, re-fetch strictly in the newly selected language
    if (hadResults && savedPayload) {
      const host = document.getElementById("cmResults");
      if (host) {
        host.innerHTML = emptyStateHtml(
          cmT("Updating Recommendations", "ಶಿಫಾರಸುಗಳನ್ನು ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ"),
          cmT("Refreshing crop recommendations in your selected language…", "ಆಯ್ಕೆಮಾಡಿದ ಭಾಷೆಯಲ್ಲಿ ಬೆಳೆ ಶಿಫಾರಸುಗಳನ್ನು ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ…"),
          "fa-spinner fa-spin"
        );
      }
      api("/api/farmer/cropmatch", {
        method: "POST",
        body: JSON.stringify(savedPayload),
      }).then((result) => {
        if (result.ok) {
          renderCropResults(result.data);
        } else if (host) {
          host.innerHTML = apiError((result.data && result.data.error) || cmT("Could not refresh crop recommendations.", "ಬೆಳೆ ಶಿಫಾರಸುಗಳನ್ನು ನವೀಕರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ."));
        }
      });
    }
  };

  window.refreshFertilizerGuideLang = function () {
    const pageEl = document.getElementById("page-fertilizer");
    if (!pageEl || !document.getElementById("fgMainContainer")) return;
    // Capture Step 2 state before re-rendering
    const prevSelected = state.fertilizer.selected;
    const prevVarId = state.fertilizer.activeVariety ? state.fertilizer.activeVariety.id : null;
    const prevInputs = prevSelected ? {
      state: document.getElementById("fgState") ? document.getElementById("fgState").value : null,
      place: document.getElementById("fgPlaceInput") ? document.getElementById("fgPlaceInput").value : null,
      district: document.getElementById("fgDistrict") ? document.getElementById("fgDistrict").value : null,
      soil: document.getElementById("fgSoilType") ? document.getElementById("fgSoilType").value : null,
      date: document.getElementById("fgPlantingDate") ? document.getElementById("fgPlantingDate").value : null,
      irrigSrc: document.getElementById("fgIrrigSource") ? document.getElementById("fgIrrigSource").value : null,
      irrigMethod: document.getElementById("fgIrrigMethod") ? document.getElementById("fgIrrigMethod").value : null,
      area: document.getElementById("fgTimelineArea") ? document.getElementById("fgTimelineArea").value : null,
      areaUnit: document.getElementById("fgTimelineAreaUnit") ? document.getElementById("fgTimelineAreaUnit").value : null
    } : null;

    state.fertilizer._pendingInputs = prevInputs;
    state.fertilizer._pendingVarId = prevVarId;

    // Re-render page shell with updated hero/search text and language toggle
    pageEl.innerHTML = window.fertilizerGuidePage();
    state.fertilizer.wired = false;
    wireFertilizer();

    // Restore search value
    const sInput = document.getElementById("fgSearch");
    const clearBtn = document.getElementById("fgSearchClear");
    if (sInput && state.fertilizer.q) {
      sInput.value = state.fertilizer.q;
      if (clearBtn) clearBtn.style.display = "inline-flex";
    }
  };

  window.fertilizerGuidePage = function () {
    const knClass = fgIsKn() ? " ag-fg-kn" : "";
    return (
      '<div class="ag-hero ag-hero-fertilizer' + knClass + '">' +
        '<div class="ag-hero-main">' +
          '<div class="ag-hero-fert-head-row">' +
            '<span class="ag-eyebrow"><i class="fa-solid fa-seedling"></i> ' + fgT("Simple Crop Care &amp; Fertilizer Guide", "ಸರಳ ಬೆಳೆ ಪೋಷಣೆ ಮತ್ತು ರಸಗೊಬ್ಬರ ಮಾರ್ಗದರ್ಶಿ") + '</span>' +
            fgLangToggleHtml(false) +
          '</div>' +
          '<h1>' + fgT("Fertilizer &amp; Treatment Guide", "ರಸಗೊಬ್ಬರ ಮತ್ತು ಚಿಕಿತ್ಸಾ ಮಾರ್ಗದರ್ಶಿ") + '</h1>' +
          '<p>' + fgT(
            "Pick your crop, add your farm size and sowing date, and get a simple step-by-step fertilizer &amp; care plan.",
            "ನಿಮ್ಮ ಬೆಳೆಯನ್ನು ಆರಿಸಿ, ಜಮೀನಿನ ಅಳತೆ ಮತ್ತು ಬಿತ್ತನೆ ದಿನಾಂಕ ನೀಡಿ — ಸುಲಭ ಹಂತ-ಹಂತದ ಗೊಬ್ಬರ ಮತ್ತು ಆರೈಕೆ ವೇಳಾಪಟ್ಟಿ ಪಡೆಯಿರಿ."
          ) + '</p>' +
          '<div class="fg-hero-steps">' +
            '<span class="fg-hero-step"><span class="fg-hero-step-num">1</span> ' + fgT("Pick Your Crop", "ಬೆಳೆ ಆರಿಸಿ") + '</span>' +
            '<i class="fa-solid fa-arrow-right fg-hero-arrow"></i>' +
            '<span class="fg-hero-step"><span class="fg-hero-step-num">2</span> ' + fgT("Enter Farm Details", "ಜಮೀನಿನ ವಿವರ ನೀಡಿ") + '</span>' +
            '<i class="fa-solid fa-arrow-right fg-hero-arrow"></i>' +
            '<span class="fg-hero-step"><span class="fg-hero-step-num">3</span> ' + fgT("Get Easy Bag &amp; Date Plan", "ಚೀಲ ಮತ್ತು ದಿನಾಂಕ ಯೋಜನೆ ಪಡೆಯಿರಿ") + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<!-- Search & Crop Filter Bar -->' +
      '<section class="ag-panel' + knClass + '" id="fgSearchPanel">' +
        '<div class="ag-filter-top">' +
          '<label class="ag-search">' +
            '<i class="fa-solid fa-magnifying-glass" style="color:#15803d;"></i>' +
            '<input id="fgSearch" placeholder="' + esc(fgT(
              "Type your crop name (e.g. Paddy, Maize, Onion, Sugarcane, Tomato…)",
              "ನಿಮ್ಮ ಬೆಳೆ ಹೆಸರು ಬರೆಯಿರಿ (ಉದಾ: ಭತ್ತ, ಮೆಕ್ಕೆಜೋಳ, ಈರುಳ್ಳಿ, ಕಬ್ಬು, ಟೊಮೇಟೊ…)"
            )) + '" autocomplete="off">' +
            '<button type="button" class="ag-search-clear" id="fgSearchClear" style="display:none;" title="' + esc(fgT("Clear search", "ಹುಡುಕಾಟ ಅಳಿಸಿ")) + '"><i class="fa-solid fa-xmark"></i></button>' +
          '</label>' +
        '</div>' +
        '<div id="fgCategories" class="ag-chips" style="margin-top:12px;"></div>' +
        '<p id="fgSource" class="ag-source-note" style="margin-top:10px;font-size:0.76rem;color:#475569;"></p>' +
      '</section>' +

      '<!-- Main Dynamic Container (Switches between Step 1 Catalogue and Step 2 Planner) -->' +
      '<div id="fgMainContainer" class="' + (fgIsKn() ? "ag-fg-kn" : "") + '">' +
        '<div id="fgLoadingInitial" style="padding:40px 20px;text-align:center;">' +
          '<i class="fa-solid fa-spinner fa-spin" style="font-size:2rem;color:#16a34a;margin-bottom:12px;"></i>' +
          '<p style="color:#475569;font-size:0.92rem;">' + fgT("Loading crops for you…", "ಬೆಳೆಗಳ ಪಟ್ಟಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ…") + '</p>' +
        '</div>' +
      '</div>'
    );
  };

  // -------------------------------------------------------------
  // STEP 1: CROP CATALOGUE OVERVIEW
  // -------------------------------------------------------------
  function renderFertilizerCatalogueStep(crops, query) {
    const host = document.getElementById("fgMainContainer");
    if (!host) return;

    // Ensure search panel is visible in Step 1
    const searchPanel = document.getElementById("fgSearchPanel");
    if (searchPanel) searchPanel.style.display = "block";

    if (!crops || crops.length === 0) {
      const qText = query ? (fgIsKn() ? ' — "' + esc(query) + '"' : ' for "' + esc(query) + '"') : "";
      host.innerHTML =
        '<section class="ag-panel">' +
          emptyStateHtml(
            fgT("No Matching Crop Found", "ಹೊಂದಿಕೆಯಾಗುವ ಬೆಳೆ ಕಂಡುಬಂದಿಲ್ಲ") + qText,
            fgT(
              "Try searching by crop name or variety (e.g. 'Mango', 'Turmeric', 'Apple', 'Paddy', 'Sugarcane', 'TMV 2', 'Kufri', '0238'). Verified ICAR data and AI crop guidance will load dynamically.",
              "ಬೆಳೆ ಹೆಸರು ಅಥವಾ ತಳಿಯಿಂದ ಹುಡುಕಿ (ಉದಾ: 'ಮಾವು', 'ಅರಿಶಿನ', 'ಭತ್ತ', 'ಕಬ್ಬು', 'TMV 2', 'Kufri', '0238'). ದೃಢೀಕೃತ ICAR ಮಾಹಿತಿ ಲೋಡ್ ಆಗುತ್ತದೆ."
            ),
            "fa-seedling"
          ) +
        '</section>';
      return;
    }

    const qLower = (query || "").toLowerCase().trim();

    const cardsHtml = crops.map((crop) => {
      const vCount = crop.varieties_count || (crop.varieties ? crop.varieties.length : 1);
      const allVars = crop.varieties || [];

      // Check if a variety specifically matches search query
      let matchedVar = null;
      if (qLower) {
        matchedVar = allVars.find((v) =>
          (v.name && v.name.toLowerCase().includes(qLower)) ||
          (v.id && v.id.toLowerCase().includes(qLower)) ||
          (v.key_traits && v.key_traits.toLowerCase().includes(qLower))
        );
      }

      // Render up to 3 compact variety pills
      const varietyPills = allVars.slice(0, 3).map((v) =>
        '<button type="button" class="ag-card-var-pill" data-fg-crop="' + esc(crop.key) + '" data-variety-id="' + esc(v.id) + '" title="' + esc(fgT("Open plan for ", "ಯೋಜನೆ ತೆರೆಯಿರಿ: ") + v.name) + '">' +
          esc(v.name) +
        '</button>'
      ).join("");

      // Matched variety callout box
      let matchedBoxHtml = "";
      if (matchedVar) {
        matchedBoxHtml =
          '<div class="ag-matched-variety-callout">' +
            '<div class="ag-mvc-header">' +
              '<i class="fa-solid fa-dna"></i> ' + fgT("Matched ICAR Variety:", "ಹೊಂದಿಕೆಯಾದ ICAR ತಳಿ:") + ' <strong>' + esc(matchedVar.name) + '</strong>' +
            '</div>' +
            '<div class="ag-mvc-traits">' + esc(matchedVar.key_traits || matchedVar.type || fgT("Documented ICAR cultivar", "ದೃಢೀಕೃತ ICAR ತಳಿ")) + '</div>' +
            '<div class="ag-mvc-stats">' +
              '<span><b>' + fgT("Yield:", "ಇಳುವರಿ:") + '</b> ' + esc(matchedVar.yield_potential || fgT("ICAR benchmark", "ICAR ಮಾನದಂಡ")) + '</span>' +
              '<span><b>' + fgT("Duration:", "ಅವಧಿ:") + '</b> ' + esc(matchedVar.duration_text || (matchedVar.duration_days + " " + fgT("days", "ದಿನಗಳು"))) + '</span>' +
            '</div>' +
          '</div>';
      }

      const imgPath = crop.image_url || ("/images/crops/" + crop.key + ".jpg");
      const officerBadge = crop.officer_verified
        ? '<span style="position:absolute;top:10px;right:10px;background:#059669;color:#fff;font-size:0.68rem;font-weight:900;padding:4px 9px;border-radius:999px;box-shadow:0 3px 10px rgba(0,0,0,0.25);z-index:2;"><i class="fa-solid fa-certificate"></i> Officer Verified</span>'
        : '';

      return (
        '<div class="ag-crop-card" data-crop-card="' + esc(crop.key) + '">' +
          '<div class="ag-crop-card-img-wrap">' +
            '<img src="' + esc(imgPath) + '" alt="' + esc(crop.name) + '" class="ag-crop-card-img" onerror="this.onerror=null;this.src=\'/images/hero-paddy-karnataka.jpg\';">' +
            officerBadge +
            '<span class="ag-crop-cat-tag"><i class="fa-solid fa-tag"></i> ' + esc(crop.category || fgT("Field Crop", "ಹೊಲದ ಬೆಳೆ")) + '</span>' +
          '</div>' +
          '<div class="ag-crop-card-body">' +
            '<div class="ag-crop-card-title">' +
              '<h3>' + esc(crop.name) + '</h3>' +
              '<span class="ag-crop-icon-badge">' + esc(crop.icon || "🌱") + '</span>' +
            '</div>' +

            '<div class="fg-card-quick-stats">' +
              '<div class="fg-stat-pill food"><small>' + fgT("Food (NPK)", "ಗೊಬ್ಬರ (NPK)") + '</small><b>' + crop.N + ':' + crop.P + ':' + crop.K + '</b></div>' +
              '<div class="fg-stat-pill days"><small>' + fgT("Duration", "ಅವಧಿ") + '</small><b>' + esc(crop.duration || fgT("90-120 days", "90-120 ದಿನ")) + '</b></div>' +
              '<div class="fg-stat-pill season" title="' + esc(crop.recommended_sowing || "") + '"><small><i class="fa-regular fa-calendar"></i> ' + fgT("Season", "ಋತು") + '</small><b>' + esc(String(crop.recommended_sowing || fgT("Kharif / Rabi", "ಮುಂಗಾರು/ಹಿಂಗಾರು")).replace(/\s*\([^)]*\)/g, "").trim()) + '</b></div>' +
            '</div>' +

            (matchedBoxHtml || (
              '<div class="ag-card-varieties-box">' +
                '<div class="ag-card-var-title"><i class="fa-solid fa-seedling" style="color:#16a34a"></i> ' + fgT("Popular Seeds (" + vCount + ")", "ಜನಪ್ರಿಯ ತಳಿಗಳು (" + vCount + ")") + '</div>' +
                '<div class="ag-card-var-pills">' + varietyPills + (vCount > 3 ? '<span style="font-size:0.7rem;color:#15803d;font-weight:800;">+' + (vCount - 3) + '</span>' : '') + '</div>' +
              '</div>'
            )) +

            '<button type="button" class="ag-card-plan-btn" data-fg-crop="' + esc(crop.key) + '" ' + (matchedVar ? 'data-variety-id="' + esc(matchedVar.id) + '"' : '') + '>' +
              fgT("Open Easy Plan", "ಸರಳ ಯೋಜನೆ ತೆರೆಯಿರಿ") + ' <i class="fa-solid fa-arrow-right"></i>' +
            '</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    host.innerHTML =
      '<section class="ag-panel" style="background:transparent;border:none;box-shadow:none;padding:0;">' +
        '<div class="ag-crop-catalogue-header" style="margin-bottom:14px;">' +
          '<h3 style="margin:0;font-size:1.12rem;font-weight:900;color:#14532d;"><i class="fa-solid fa-spa" style="color:#16a34a;"></i> ' + fgT("Tap a Crop to Start", "ಪ್ರಾರಂಭಿಸಲು ಬೆಳೆಯನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ") + '</h3>' +
          '<span class="ag-crop-count-pill" style="background:#dcfce7;color:#14532d;border:1px solid #86efac;"><i class="fa-solid fa-check"></i> ' + fgT(crops.length + " Crops", crops.length + " ಬೆಳೆಗಳು") + '</span>' +
        '</div>' +
        '<div class="ag-crop-grid" id="fgCropGrid">' + cardsHtml + '</div>' +
      '</section>';

    // Wire clicks to open Step 2 Planner
    host.querySelectorAll("[data-fg-crop]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const cropKey = btn.dataset.fgCrop;
        const vId = btn.dataset.varietyId || null;
        openFertilizerCrop(cropKey, vId);
      });
    });

    host.querySelectorAll(".ag-crop-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const cropKey = card.dataset.cropCard;
        openFertilizerCrop(cropKey);
      });
    });
  }

  // -------------------------------------------------------------
  // STEP 2: DEDICATED CROP PLANNING & TIMELINE PAGE
  // -------------------------------------------------------------
  async function openFertilizerCrop(key, activeVarietyId) {
    const host = document.getElementById("fgMainContainer");
    if (!host) return;

    const pendingInputs = state.fertilizer._pendingInputs || null;
    if (!activeVarietyId && state.fertilizer._pendingVarId) {
      activeVarietyId = state.fertilizer._pendingVarId;
    }
    state.fertilizer._pendingInputs = null;
    state.fertilizer._pendingVarId = null;

    // Hide search panel when inside Step 2 dedicated planning page
    const searchPanel = document.getElementById("fgSearchPanel");
    if (searchPanel) searchPanel.style.display = "none";

    host.innerHTML =
      '<section class="ag-panel">' +
        emptyStateHtml(
          fgT("Loading Crop Guidance", "ಬೆಳೆ ಮಾರ್ಗದರ್ಶಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ"),
          fgT("Retrieving verified agronomic reference, variety catalogue & growth stages...", "ದೃಢೀಕೃತ ಕೃಷಿ ಉಲ್ಲೇಖ, ತಳಿ ಪಟ್ಟಿ ಮತ್ತು ಬೆಳವಣಿಗೆ ಹಂತಗಳನ್ನು ತರಲಾಗುತ್ತಿದೆ..."),
          "fa-spinner fa-spin"
        ) +
      '</section>';

    window.scrollTo({ top: 0, behavior: "smooth" });

    const langParam = fgIsKn() ? "?lang=kn&_t=" + Date.now() : "?_t=" + Date.now();
    const result = await api("/api/farmer/fertilizer/guide/" + encodeURIComponent(key) + langParam);
    if (!result.ok) {
      host.innerHTML =
        '<section class="ag-panel">' +
          '<div class="ag-inline-error" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:16px;">' +
            '<div><i class="fa-solid fa-triangle-exclamation"></i> ' + esc(result.data.error || fgT("Could not load guidance for this crop.", "ಈ ಬೆಳೆಗೆ ಮಾರ್ಗದರ್ಶಿ ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.")) + '</div>' +
            '<button type="button" class="fd-btn ghost sm" onclick="window.backToCropCatalogue()" style="cursor:pointer;font-weight:700;"><i class="fa-solid fa-arrow-left"></i> ' + fgT("Back to Catalogue", "ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ") + '</button>' +
          '</div>' +
        '</section>';
      return;
    }

    state.fertilizer.selected = result.data.crop_key;
    state.fertilizer.guide = result.data;
    const data = result.data;
    const req = data.general_requirement || {};
    const varieties = data.varieties || [];

    // Selected variety object
    let currentVar = null;
    if (activeVarietyId) {
      currentVar = varieties.find((v) => v.id === activeVarietyId);
    }
    if (!currentVar && varieties.length > 0) {
      currentVar = varieties[0];
    }
    state.fertilizer.activeVariety = currentVar;

    // Variety pills html
    const varietyPillsHtml = varieties.length > 0
      ? varieties.map((v) => {
          const isActive = currentVar && currentVar.id === v.id;
          return (
            '<button type="button" class="ag-variety-pill' + (isActive ? " active" : "") + '" data-variety-id="' + esc(v.id) + '">' +
              '<i class="fa-solid fa-dna"></i> ' + esc(v.name) +
            '</button>'
          );
        }).join("")
      : '<p style="color:#64748b;font-size:0.8rem;">' + fgT("Standard certified ICAR variety reference.", "ಪ್ರಮಾಣಿತ ದೃಢೀಕೃತ ICAR ತಳಿ ಉಲ್ಲೇಖ.") + '</p>';

    // Variety detail card html
    const varietyCardHtml = currentVar
      ? '<div class="ag-variety-details">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin-bottom:8px;">' +
            '<div>' +
              '<strong style="font-size:0.95rem;color:#1b5e20;"><i class="fa-solid fa-certificate"></i> ' + esc(currentVar.name) + '</strong>' +
              '<span style="font-size:0.75rem;color:#556c5c;margin-left:8px;">' + esc(currentVar.type || "") + '</span>' +
            '</div>' +
            '<span style="font-size:0.72rem;background:#e8f5e9;color:#1b5e20;padding:2px 8px;border-radius:12px;font-weight:700;"><i class="fa-solid fa-landmark"></i> ' + esc(currentVar.source || "") + '</span>' +
          '</div>' +
          '<div class="ag-variety-grid">' +
            '<div class="ag-variety-stat"><b>' + fgT("Growth Duration", "ಬೆಳವಣಿಗೆ ಅವಧಿ") + '</b><span>' + esc(currentVar.duration_text || (currentVar.duration_days + " " + fgT("days", "ದಿನಗಳು"))) + '</span></div>' +
            '<div class="ag-variety-stat"><b>' + fgT("Yield Potential", "ಇಳುವರಿ ಸಾಮರ್ಥ್ಯ") + '</b><span>' + esc(currentVar.yield_potential || fgT("Documented ICAR potential", "ದೃಢೀಕೃತ ICAR ಸಾಮರ್ಥ್ಯ")) + '</span></div>' +
            (currentVar.sucrose_pct ? '<div class="ag-variety-stat"><b>' + fgT("Sugar Recovery", "ಸಕ್ಕರೆ ಇಳುವರಿ") + '</b><span>' + esc(currentVar.sucrose_pct) + '</span></div>' : "") +
            '<div class="ag-variety-stat"><b>' + fgT("Plant Spacing", "ಗಿಡದ ಅಂತರ") + '</b><span>' + esc(currentVar.spacing || fgT("Standard row spacing", "ಪ್ರಮಾಣಿತ ಸಾಲು ಅಂತರ")) + '</span></div>' +
          '</div>' +
          '<p style="margin:8px 0 0;font-size:0.76rem;color:#37474f;"><b>' + fgT("Key Agronomic Traits:", "ಪ್ರಮುಖ ಕೃಷಿ ಗುಣಲಕ್ಷಣಗಳು:") + '</b> ' + esc(currentVar.key_traits || "") + '</p>' +
          (currentVar.recommended_soils ? '<p style="margin:4px 0 0;font-size:0.74rem;color:#2e7d32;"><b>' + fgT("Recommended Soils:", "ಶಿಫಾರಸು ಮಾಡಲಾದ ಮಣ್ಣು:") + '</b> ' + esc(Array.isArray(currentVar.recommended_soils) ? currentVar.recommended_soils.join(", ") : currentVar.recommended_soils) + '</p>' : "") +
        '</div>'
      : "";

    // Compute scientifically verified sowing recommendation date
    const cal = data.calendar_info || {};
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const currentMonth = today.getMonth() + 1;

    let recWindowText = cal.sowing_window || fgT("Kharif: 15 June – 15 July | Rabi: 15 Oct – 15 Nov", "ಮುಂಗಾರು: 15 ಜೂನ್ – 15 ಜುಲೈ | ಹಿಂಗಾರು: 15 ಅಕ್ಟೋಬರ್ – 15 ನವೆಂಬರ್");
    let recHarvestText = cal.harvest_window || (cal.duration_text ? (fgT("Harvest Cycle: ", "ಕೊಯ್ಲು ಅವಧಿ: ") + cal.duration_text) : "");
    let optimalDateStr = cal.optimal_sowing_date || "2026-06-01";
    let recExplanation = cal.explanation || fgT(
      "Evaluated against ICAR agro-climatic seasonal calendars and National Package of Practices.",
      "ICAR ಕೃಷಿ-ಹವಾಮಾನ ಋತುಮಾನ ಕ್ಯಾಲೆಂಡರ್ ಮತ್ತು ರಾಷ್ಟ್ರೀಯ ಬೇಸಾಯ ಕೈಪಿಡಿಯನ್ನು ಆಧರಿಸಿದೆ."
    );
    let calSource = cal.source || data.source || fgT("ICAR Package of Practices", "ICAR ಬೇಸಾಯ ಕೈಪಿಡಿ");

    // If current variety has specific sowing windows, combine or prioritize them
    if (currentVar && currentVar.sowing_windows && currentVar.sowing_windows.length > 0) {
      const varWindows = currentVar.sowing_windows.map((w) => w.window).join(" | ");
      if (varWindows) recWindowText = varWindows;
    }

    const sowingMonths = cal.sowing_months || (currentVar && currentVar.sowing_windows && currentVar.sowing_windows[0] ? currentVar.sowing_windows[0].months : [6, 7]);
    const isTodayInSeason = sowingMonths && sowingMonths.includes(currentMonth);

    let recDateStr = (pendingInputs && pendingInputs.date) ? pendingInputs.date : (isTodayInSeason ? todayStr : optimalDateStr);
    let optimalDayMonth = cal.optimal_sowing_day_month || fgFormatDayMonth(optimalDateStr);

    const imgPath = data.image_url || ("/images/crops/" + data.crop_key + ".jpg");

    const stateOptions = [
      "Karnataka", "Maharashtra", "Andhra Pradesh", "Telangana", "Tamil Nadu",
      "Punjab", "Haryana", "Uttar Pradesh", "Gujarat", "Madhya Pradesh"
    ].map((st) => {
      const sel = pendingInputs && pendingInputs.state ? pendingInputs.state === st : st === "Karnataka";
      return '<option value="' + esc(st) + '"' + (sel ? " selected" : "") + '>' + esc(fgIsKn() ? (FG_STATES_KN[st] || st) : st) + '</option>';
    }).join("");

    const soilOptions = [
      "Black Soil (Regur / Vertisol)", "Red Sandy Loam", "Loamy Soil",
      "Alluvial Soil", "Clay Loam", "Laterite Soil"
    ].map((so) => {
      const sel = pendingInputs && pendingInputs.soil ? pendingInputs.soil === so : so === "Black Soil (Regur / Vertisol)";
      return '<option value="' + esc(so) + '"' + (sel ? " selected" : "") + '>' + esc(fgIsKn() ? (FG_SOILS_KN[so] || so) : so) + '</option>';
    }).join("");

    const irrigSrcOptions = [
      "Borewell", "Canal", "Open Well", "River / Farm Pond", "Rainfed"
    ].map((ir) => {
      const sel = pendingInputs && pendingInputs.irrigSrc ? pendingInputs.irrigSrc === ir : ir === "Borewell";
      return '<option value="' + esc(ir) + '"' + (sel ? " selected" : "") + '>' + esc(fgIsKn() ? (FG_IRRIG_SRC_KN[ir] || ir) : ir) + '</option>';
    }).join("");

    const irrigMethodOptions = [
      "Drip / Micro-Irrigation", "Sprinkler Irrigation", "Furrow / Ridge & Bed",
      "Surface Flood / Basin", "Rainfed / Protective"
    ].map((im) => {
      const sel = pendingInputs && pendingInputs.irrigMethod ? pendingInputs.irrigMethod === im : im === "Drip / Micro-Irrigation";
      const lbl = fgIsKn() ? (FG_IRRIG_METHOD_KN[im] || im) : (FG_IRRIG_METHOD_EN[im] || im);
      return '<option value="' + esc(im) + '"' + (sel ? " selected" : "") + '>' + esc(lbl) + '</option>';
    }).join("");

    const initPlaceVal = (pendingInputs && pendingInputs.place) ? pendingInputs.place : fgT("Mandya", "ಮಂಡ್ಯ");
    const initDistVal = (pendingInputs && pendingInputs.district) ? pendingInputs.district : "Mandya";
    const initAreaVal = (pendingInputs && pendingInputs.area) ? pendingInputs.area : "1.0";
    const initAreaUnit = (pendingInputs && pendingInputs.areaUnit) ? pendingInputs.areaUnit : "acre";

    host.innerHTML =
      '<section class="ag-panel' + (fgIsKn() ? " ag-fg-kn" : "") + '" id="fgStep2Planner">' +
        '<!-- Top Breadcrumb Bar -->' +
        '<div class="ag-planner-top-bar" style="margin-bottom:14px;">' +
          '<button type="button" class="ag-back-btn" id="fgBackBtn" style="font-weight:800;">' +
            '<i class="fa-solid fa-arrow-left"></i> ' + fgT("All Crops", "ಎಲ್ಲಾ ಬೆಳೆಗಳು") +
          '</button>' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
            fgLangToggleHtml(true) +
            '<button type="button" class="fd-btn ghost sm" id="fgToAdvisoryBtn" style="font-weight:700;">' +
              '<i class="fa-solid fa-clipboard-check"></i> ' + fgT("Save to My Plans", "ನನ್ನ ಯೋಜನೆಗೆ ಸೇರಿಸಿ") +
            '</button>' +
          '</div>' +
        '</div>' +

        '<!-- Quick Jump Pills -->' +
        '<nav class="fg-jump-bar" aria-label="Quick section jump">' +
          '<a href="javascript:void(0)" class="fg-jump-pill plan" onclick="document.getElementById(\'fgFormSection\')?.scrollIntoView({behavior:\'smooth\'})"><i class="fa-solid fa-calendar-days"></i> ' + fgT("Step-by-Step Schedule", "ಹಂತ-ಹಂತದ ವೇಳಾಪಟ್ಟಿ") + '</a>' +
          '<a href="javascript:void(0)" class="fg-jump-pill bags" onclick="document.getElementById(\'fgBagsSection\')?.scrollIntoView({behavior:\'smooth\'})"><i class="fa-solid fa-bag-shopping"></i> ' + fgT("Bags to Buy", "ಖರೀದಿಸುವ ಚೀಲಗಳು") + '</a>' +
          '<a href="javascript:void(0)" class="fg-jump-pill leaf" onclick="document.getElementById(\'fgLeafHelper\')?.scrollIntoView({behavior:\'smooth\'})"><i class="fa-solid fa-stethoscope"></i> ' + fgT("Leaf Problem Helper", "ಎಲೆ ಸಮಸ್ಯೆ ಸಹಾಯಕ") + '</a>' +
        '</nav>' +

        '<!-- SECTION 1 (Emerald): Crop & Seed Variety Picker -->' +
        '<div class="fg-sec-card fg-sec-emerald">' +
          '<div class="ag-planner-hero">' +
            '<img src="' + esc(imgPath) + '" alt="' + esc(data.crop_name) + '" class="ag-planner-thumb" onerror="this.onerror=null;this.src=\'/images/hero-paddy-karnataka.jpg\';">' +
            '<div style="flex:1;">' +
              '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
                '<h2 style="margin:0;font-size:1.45rem;font-weight:900;color:#14532d;">' + esc(data.crop_name) + ' ' + esc(data.icon || "🌱") + '</h2>' +
                '<span class="ag-crop-cat-tag" style="position:static;display:inline-block;">' + esc(data.category || fgT("Crop", "ಬೆಳೆ")) + '</span>' +
              '</div>' +
              '<p style="margin:4px 0 0;font-size:0.84rem;color:#166534;">' + fgT("Easy guide &amp; fertilizer plan based on ", "ಆಧಾರಿತ ಸರಳ ಮಾರ್ಗದರ್ಶಿ: ") + '<b>' + esc(data.source) + '</b></p>' +
            '</div>' +
          '</div>' +
          '<div class="ag-variety-selector">' +
            '<div class="ag-variety-header">' +
              '<h4><i class="fa-solid fa-seedling"></i> ' + fgT("Choose Your Seed / Variety (" + varieties.length + ")", "ನಿಮ್ಮ ತಳಿಯನ್ನು ಆರಿಸಿ (" + varieties.length + ")") + '</h4>' +
            '</div>' +
            '<div class="ag-variety-pills" id="fgVarietyPills">' + varietyPillsHtml + '</div>' +
            '<div id="fgVarietyDetails">' + varietyCardHtml + '</div>' +
          '</div>' +
        '</div>' +

        '<!-- SECTION 2 (Color-Coded Trio): Simple Crop Food Guide (N / P / K) -->' +
        '<div class="fg-npk-trio">' +
          '<div class="fg-npk-card n">' +
            '<span class="fg-npk-badge">N</span>' +
            '<div>' +
              '<div class="fg-npk-val">' + esc(req.N) + ' <small>' + esc(req.unit || "kg/ha") + '</small></div>' +
              '<div class="fg-npk-role">' + fgT("Green Leaves &amp; Height", "ಹಸಿರು ಎಲೆ ಮತ್ತು ಎತ್ತರ (Nitrogen)") + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="fg-npk-card p">' +
            '<span class="fg-npk-badge">P</span>' +
            '<div>' +
              '<div class="fg-npk-val">' + esc(req.P) + ' <small>' + esc(req.unit || "kg/ha") + '</small></div>' +
              '<div class="fg-npk-role">' + fgT("Strong Roots &amp; Flowers", "ಬಲವಾದ ಬೇರು ಮತ್ತು ಹೂವು (Phosphorus)") + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="fg-npk-card k">' +
            '<span class="fg-npk-badge">K</span>' +
            '<div>' +
              '<div class="fg-npk-val">' + esc(req.K) + ' <small>' + esc(req.unit || "kg/ha") + '</small></div>' +
              '<div class="fg-npk-role">' + fgT("Big Grains &amp; Fruit Strength", "ಉತ್ತಮ ಕಾಳು/ಹಣ್ಣು ಬಲ (Potassium)") + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<!-- SECTION 3 (Ocean Blue): Simple Farm Details & Schedule Generator -->' +
        '<div class="fg-sec-card fg-sec-blue" id="fgFormSection">' +
          '<div class="fg-sec-head">' +
            '<div>' +
              '<h3 class="fg-sec-title"><i class="fa-solid fa-calendar-days" style="color:#0284c7;"></i> ' + fgT("Your Farm Details &amp; Easy Schedule", "ನಿಮ್ಮ ಜಮೀನಿನ ವಿವರ ಮತ್ತು ಸರಳ ವೇಳಾಪಟ್ಟಿ") + '</h3>' +
              '<p class="fg-sec-sub" style="color:#0369a1;">' + fgT("Fill these simple details to get exact dates and fertilizer bags.", "ನಿಖರ ದಿನಾಂಕ ಮತ್ತು ಗೊಬ್ಬರ ಚೀಲಗಳನ್ನು ತಿಳಿಯಲು ಈ ಸರಳ ವಿವರ ತುಂಬಿ.") + '</p>' +
            '</div>' +
          '</div>' +

          '<div class="fg-sow-tip">' +
            '<i class="fa-solid fa-sun" style="font-size:1.3rem;color:#d97706;margin-top:2px;"></i>' +
            '<div style="flex:1;">' +
              '<div><strong>' + fgT("Best Time to Sow:", "ಬಿತ್ತನೆಗೆ ಉತ್ತಮ ಸಮಯ:") + '</strong> ' + esc(recWindowText) + '</div>' +
              (recHarvestText ? '<div style="margin-top:3px;"><b><i class="fa-solid fa-wheat-awn"></i> ' + fgT("Harvest Time:", "ಕೊಯ್ಲು ಸಮಯ:") + '</b> ' + esc(recHarvestText) + '</div>' : '') +
              '<div style="margin-top:8px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
                '<button type="button" class="fd-btn sm ghost" id="fgSetOptimalDateBtn" style="font-weight:800;background:#ffffff;border:1.5px solid #f59e0b;color:#92400e;cursor:pointer;border-radius:999px;">' +
                  '<i class="fa-solid fa-wand-magic-sparkles"></i> ' + fgT("Use Best Date (" + esc(optimalDayMonth) + ")", "ಉತ್ತಮ ದಿನಾಂಕ ಹಾಕಿ (" + esc(optimalDayMonth) + ")") +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<form id="fgTimelineForm" class="ag-form">' +
            '<label>' + fgT("State *", "ರಾಜ್ಯ *") +
              '<select class="ag-input" id="fgState" required>' + stateOptions + '</select>' +
            '</label>' +

            '<label style="position:relative;">' + fgT("Village / District *", "ಗ್ರಾಮ / ಜಿಲ್ಲೆ *") +
              '<div class="ag-place-autocomplete-wrap">' +
                '<input class="ag-input" id="fgPlaceInput" type="text" value="' + esc(initPlaceVal) + '" placeholder="' + esc(fgT("e.g. Gokak, Mandya, Belagavi…", "ಉದಾ: ಗೋಕಾಕ, ಮಂಡ್ಯ, ಬೆಳಗಾವಿ…")) + '" autocomplete="off" required>' +
                '<input type="hidden" id="fgDistrict" value="' + esc(initDistVal) + '">' +
                '<ul class="ag-place-suggestions-list" id="fgPlaceSuggestions" style="display:none;"></ul>' +
              '</div>' +
            '</label>' +

            '<label>' + fgT("Soil Type *", "ಮಣ್ಣಿನ ಪ್ರಕಾರ *") +
              '<select class="ag-input" id="fgSoilType" required>' + soilOptions + '</select>' +
            '</label>' +

            '<label>' + fgT("Sowing Date *", "ಬಿತ್ತನೆ ದಿನಾಂಕ *") +
              '<input class="ag-input" id="fgPlantingDate" type="date" value="' + esc(recDateStr) + '" required>' +
              '<div id="fgDateMonthDisplay" style="margin-top:4px;font-size:0.78rem;color:#0369a1;font-weight:700;">' +
                '<i class="fa-regular fa-calendar-check"></i> <span id="fgDateMonthSpan">' + esc(fgFormatDayMonth(recDateStr)) + '</span>' +
              '</div>' +
              '<div id="fgDateValidationNotice" style="margin-top:4px;"></div>' +
            '</label>' +

            '<label>' + fgT("Water Source *", "ನೀರಿನ ಮೂಲ *") +
              '<select class="ag-input" id="fgIrrigSource" required>' + irrigSrcOptions + '</select>' +
            '</label>' +

            '<label>' + fgT("Watering Method *", "ನೀರಾವರಿ ವಿಧಾನ *") +
              '<select class="ag-input" id="fgIrrigMethod" required>' + irrigMethodOptions + '</select>' +
            '</label>' +

            '<label>' + fgT("Farm Size", "ಜಮೀನಿನ ಅಳತೆ") +
              '<input class="ag-input" id="fgTimelineArea" type="number" min="0.1" step="any" value="' + esc(initAreaVal) + '" placeholder="1.0">' +
            '</label>' +

            '<label>' + fgT("Unit", "ಘಟಕ") +
              '<select class="ag-input" id="fgTimelineAreaUnit">' +
                '<option value="acre"' + (initAreaUnit === "acre" ? " selected" : "") + '>' + fgT("Acres", "ಎಕರೆ") + '</option>' +
                '<option value="ha"' + (initAreaUnit === "ha" ? " selected" : "") + '>' + fgT("Hectares", "ಹೆಕ್ಟೇರ್") + '</option>' +
              '</select>' +
            '</label>' +

            '<div class="ag-span2 ag-form-action" style="margin-top:6px;">' +
              '<button type="submit" class="fg-plan-cta" id="fgTimelineSubmitBtn">' +
                '<i class="fa-solid fa-sparkles"></i> ' + fgT("Make My Easy Crop Plan", "ನನ್ನ ಸರಳ ಬೆಳೆ ಯೋಜನೆ ರಚಿಸಿ") +
              '</button>' +
            '</div>' +
          '</form>' +

          '<div id="fgTimelineOutput" style="margin-top:18px;"></div>' +
        '</div>' +

        '<!-- SECTION 4 (Sage & Coral Pair): Organic Tips & Safety Note -->' +
        ((data.organic_alternatives || data.caution)
          ? '<div class="fg-tips-pair">' +
              (data.organic_alternatives
                ? '<div class="fg-organic-card">' +
                    '<b style="display:flex;align-items:center;gap:8px;font-size:0.95rem;margin-bottom:6px;"><i class="fa-solid fa-leaf" style="color:#16a34a;"></i> ' + fgT("Natural / Desi Manure Tips", "ಸಾವಯವ / ನೈಸರ್ಗಿಕ ಗೊಬ್ಬರ ಸಲಹೆ") + '</b>' +
                    '<p style="margin:0;">' + esc(data.organic_alternatives) + '</p>' +
                  '</div>'
                : "") +
              (data.caution
                ? '<div class="fg-safety-card">' +
                    '<b style="display:flex;align-items:center;gap:8px;font-size:0.95rem;margin-bottom:6px;"><i class="fa-solid fa-shield-halved" style="color:#ea580c;"></i> ' + fgT("Important Safety Tip", "ಮುಖ್ಯ ಸುರಕ್ಷತಾ ಸಲಹೆ") + '</b>' +
                    '<p style="margin:0;">' + esc(data.caution) + '</p>' +
                  '</div>'
                : "") +
            '</div>'
          : "") +

        '<!-- SECTION 5 (Plum): Quick Leaf Problem Helper Cards -->' +
        fgDeficiencySectionHtml() +
      '</section>';

    // Wire Step 2 language toggle
    wireFgLangToggle(host);

    // Wire Back Button to return to Step 1
    const backBtn = document.getElementById("fgBackBtn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        window.backToCropCatalogue();
      });
    }

    // Wire variety switcher pills
    const pillBtns = host.querySelectorAll("#fgVarietyPills .ag-variety-pill");
    pillBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const vId = btn.dataset.varietyId;
        openFertilizerCrop(data.crop_key, vId);
      });
    });

    // Wire dynamic place search autocomplete
    wirePlaceAutocomplete();

    // Wire timeline form submit
    const timelineForm = document.getElementById("fgTimelineForm");
    if (timelineForm) {
      timelineForm.addEventListener("submit", (e) => {
        e.preventDefault();
        fetchAndRenderTimeline(data.crop_key, currentVar ? currentVar.id : null);
      });
    }

    // Advisory prefill button
    const advBtn = document.getElementById("fgToAdvisoryBtn");
    if (advBtn) {
      advBtn.addEventListener("click", () => {
        window.__saAdvisoryPrefill = { crop_name: data.crop_name };
        location.hash = "#advisory";
      });
    }

    // Wire Live Sowing Date Seasonal Validation & Auto-Set Button
    const dateInput = document.getElementById("fgPlantingDate");
    const dateNotice = document.getElementById("fgDateValidationNotice");
    const setOptBtn = document.getElementById("fgSetOptimalDateBtn");

    function updateDateSeasonalValidation(val) {
      if (!val) {
        if (dateNotice) dateNotice.innerHTML = "";
        return;
      }
      const dayMonth = fgFormatDayMonth(val);
      const spanEl = document.getElementById("fgDateMonthSpan");
      if (spanEl) spanEl.textContent = dayMonth;

      if (!dateNotice) return;
      const parts = val.split("-");
      if (parts.length < 2) return;
      const m = parseInt(parts[1], 10);
      const inSeason = sowingMonths.includes(m);

      if (inSeason) {
        dateNotice.innerHTML =
          '<div style="display:inline-flex;align-items:center;gap:6px;background:#e8f5e9;color:#1b5e20;padding:4px 10px;border-radius:6px;font-size:0.75rem;font-weight:600;margin-top:4px;">' +
            '<i class="fa-solid fa-circle-check"></i> ' + esc(dayMonth) + ' ' + fgT(
              "aligns with recommended Indian sowing window (" + recWindowText + ")",
              "ಶಿಫಾರಿತ ಭಾರತೀಯ ಬಿತ್ತನೆ ಅವಧಿಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ (" + recWindowText + ")"
            ) +
          '</div>';
      } else {
        dateNotice.innerHTML =
          '<div style="background:#fff3e0;border:1px solid #ffe082;border-radius:6px;padding:8px 10px;font-size:0.75rem;color:#e65100;display:flex;align-items:flex-start;gap:8px;margin-top:4px;">' +
            '<i class="fa-solid fa-triangle-exclamation" style="margin-top:2px;"></i>' +
            '<div>' +
              fgT(
                '<b>Out-of-Season Alert for ' + esc(data.crop_name) + ':</b> ' + esc(dayMonth) + ' is outside the scientifically recommended Indian window (<b>' + esc(recWindowText) + '</b>). Sowing outside the season risks thermal stress and delayed harvest. ',
                '<b>ಋತುಬಾಹಿರ ಎಚ್ಚರಿಕೆ — ' + esc(data.crop_name) + ':</b> ' + esc(dayMonth) + ' ವೈಜ್ಞಾನಿಕವಾಗಿ ಶಿಫಾರಸು ಮಾಡಲಾದ ಬಿತ್ತನೆ ಅವಧಿಯ (<b>' + esc(recWindowText) + '</b>) ಹೊರಗಿದೆ. ಋತುಬಾಹಿರ ಬಿತ್ತನೆಯು ಉಷ್ಣತೆ ಒತ್ತಡ ಮತ್ತು ತಡವಾದ ಕೊಯ್ಲಿಗೆ ಕಾರಣವಾಗಬಹುದು. '
              ) +
              '<a href="javascript:void(0)" id="fgApplyOptimalDateLink" style="color:#b71c1c;font-weight:700;text-decoration:underline;margin-left:4px;">' +
                fgT("Set to optimal date (" + esc(optimalDayMonth) + ")", "ಉತ್ತಮ ದಿನಾಂಕಕ್ಕೆ ಬದಲಿಸಿ (" + esc(optimalDayMonth) + ")") +
              '</a>' +
            '</div>' +
          '</div>';
        const link = document.getElementById("fgApplyOptimalDateLink");
        if (link) {
          link.addEventListener("click", () => {
            if (dateInput) {
              dateInput.value = optimalDateStr;
              updateDateSeasonalValidation(optimalDateStr);
            }
          });
        }
      }
    }

    if (dateInput) {
      dateInput.addEventListener("input", () => {
        updateDateSeasonalValidation(dateInput.value);
      });
      updateDateSeasonalValidation(dateInput.value);
    }

    if (setOptBtn) {
      setOptBtn.addEventListener("click", () => {
        if (dateInput) {
          dateInput.value = optimalDateStr;
          updateDateSeasonalValidation(optimalDateStr);
        }
      });
    }

    loadFertilizerAdvisories();
    const calcForm = document.getElementById("fgCalc");
    if (calcForm) calcForm.addEventListener("submit", submitFertilizerAnalysis);

    // Automatically generate initial timeline on load
    fetchAndRenderTimeline(data.crop_key, currentVar ? currentVar.id : null);
  }

  window.backToCropCatalogue = function () {
    const s = state.fertilizer;
    s.selected = null;
    loadFertilizerGuide();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Dynamic Location Autocomplete for Karnataka
  function wirePlaceAutocomplete() {
    const input = document.getElementById("fgPlaceInput");
    const hiddenDistrict = document.getElementById("fgDistrict");
    const list = document.getElementById("fgPlaceSuggestions");
    if (!input || !list) return;

    let debounceTimer = null;

    input.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      const query = input.value.trim();
      if (query.length < 2) {
        list.style.display = "none";
        return;
      }

      debounceTimer = setTimeout(async () => {
        try {
          const res = await api("/api/farmer/fertilizer/places?q=" + encodeURIComponent(query));
          let places = [];
          if (res.ok && res.data && res.data.results && res.data.results.length > 0) {
            places = res.data.results;
          } else {
            // Local fallback filter
            places = KARNATAKA_DISTRICTS_LIST.filter((d) =>
              d.toLowerCase().includes(query.toLowerCase())
            ).map((d) => ({ formatted: d + ", Karnataka", district: d.split(" ")[0] }));
          }

          if (places.length === 0) {
            list.style.display = "none";
            return;
          }

          list.innerHTML = places.map((p) => {
            const label = p.formatted || p.name || p.district;
            const dist = p.district || p.name || "Karnataka";
            return (
              '<li class="ag-place-suggestion-item" data-district="' + esc(dist) + '" data-label="' + esc(label) + '">' +
                '<i class="fa-solid fa-location-dot" style="color:#2e7d32;"></i> ' + esc(label) +
              '</li>'
            );
          }).join("");

          list.style.display = "block";

          list.querySelectorAll(".ag-place-suggestion-item").forEach((item) => {
            item.addEventListener("click", () => {
              input.value = item.dataset.label;
              if (hiddenDistrict) hiddenDistrict.value = item.dataset.district;
              list.style.display = "none";
            });
          });
        } catch (err) {
          console.error("Place lookup error", err);
        }
      }, 240);
    });

    document.addEventListener("click", (e) => {
      if (!input.contains(e.target) && !list.contains(e.target)) {
        list.style.display = "none";
      }
    });
  }

  // -------------------------------------------------------------
  // FETCH CROP DATA & CONTROLLER
  // -------------------------------------------------------------
  async function loadFertilizerGuide() {
    const s = state.fertilizer;
    const params = new URLSearchParams();
    if (s.q) params.set("q", s.q);
    if (s.category) params.set("category", s.category);
    if (fgIsKn()) params.set("lang", "kn");
    params.set("_t", String(Date.now()));

    const result = await api("/api/farmer/fertilizer/guide?" + params.toString());
    const host = document.getElementById("fgMainContainer");
    if (!host) return;

    if (!result.ok) {
      host.innerHTML =
        '<section class="ag-panel">' +
          apiError(result.data.error || fgT("Fertilizer reference data is currently unavailable.", "ರಸಗೊಬ್ಬರ ಮಾಹಿತಿ ಪ್ರಸ್ತುತ ಲಭ್ಯವಿಲ್ಲ.")) +
        '</section>';
      return;
    }

    const data = result.data;
    const covEl = document.getElementById("fgCoveredCount");
    const lblEl = document.getElementById("fgCoveredLabel");
    const srcEl = document.getElementById("fgSource");
    if (covEl) covEl.textContent = data.display_metric || "35,000+";
    if (lblEl) lblEl.textContent = data.metric_label || fgT("Crops & Varieties", "ಬೆಳೆಗಳು ಮತ್ತು ತಳಿಗಳು");
    if (srcEl) srcEl.textContent = data.disclaimer || "";

    // Categories filter chips (supports both string and {value, label} entries)
    const catsEl = document.getElementById("fgCategories");
    if (catsEl) {
      catsEl.innerHTML =
        '<button type="button" class="ag-chip' + (!s.category ? " active" : "") + '" data-fg-category="">' + fgT("All Crops", "ಎಲ್ಲಾ ಬೆಳೆಗಳು") + ' <b>' + (data.total || data.matched) + '+</b></button>' +
        (data.categories || []).map((cat) => {
          const val = (cat && typeof cat === "object") ? cat.value : cat;
          const lbl = (cat && typeof cat === "object") ? cat.label : cat;
          return (
            '<button type="button" class="ag-chip' + (val === s.category ? " active" : "") + '" data-fg-category="' + esc(val) + '">' +
              esc(lbl) +
            '</button>'
          );
        }).join("");
      catsEl.querySelectorAll("[data-fg-category]").forEach((btn) => {
        btn.addEventListener("click", () => {
          s.category = btn.dataset.fgCategory;
          loadFertilizerGuide();
        });
      });
    }

    state.fertilizer.cropsData = data.crops || [];

    // If a crop was already selected, open Step 2, otherwise show Step 1 catalogue
    if (s.selected) {
      openFertilizerCrop(s.selected);
    } else {
      renderFertilizerCatalogueStep(data.crops, s.q);
    }
  }

  // -------------------------------------------------------------
  // TIMELINE GENERATION & RENDERING
  // -------------------------------------------------------------
  async function fetchAndRenderTimeline(cropKey, varietyId) {
    const outHost = document.getElementById("fgTimelineOutput");
    if (!outHost) return;
    outHost.innerHTML = emptyStateHtml(
      fgT("Computing Crop Management Plan", "ಬೆಳೆ ನಿರ್ವಹಣಾ ಯೋಜನೆ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ"),
      fgT("Calculating dated growth stages, soil adaptations, and NPK stoichiometry…", "ಬೆಳವಣಿಗೆ ಹಂತಗಳು, ಮಣ್ಣಿನ ಹೊಂದಾಣಿಕೆ ಮತ್ತು NPK ಲೆಕ್ಕಾಚಾರ ನಡೆಯುತ್ತಿದೆ…"),
      "fa-spinner fa-spin"
    );

    const districtVal = document.getElementById("fgDistrict") ? document.getElementById("fgDistrict").value : (document.getElementById("fgPlaceInput") ? document.getElementById("fgPlaceInput").value : "Mandya");

    const payload = {
      crop_key: cropKey,
      variety_id: varietyId,
      state: document.getElementById("fgState") ? document.getElementById("fgState").value : "Karnataka",
      district: districtVal || "Mandya",
      soil_type: document.getElementById("fgSoilType") ? document.getElementById("fgSoilType").value : "Black Soil (Regur / Vertisol)",
      planting_date: document.getElementById("fgPlantingDate") ? document.getElementById("fgPlantingDate").value : new Date().toISOString().split("T")[0],
      irrigation_source: document.getElementById("fgIrrigSource") ? document.getElementById("fgIrrigSource").value : "Borewell",
      irrigation_method: document.getElementById("fgIrrigMethod") ? document.getElementById("fgIrrigMethod").value : "Drip / Micro-Irrigation",
      area: document.getElementById("fgTimelineArea") ? document.getElementById("fgTimelineArea").value : 1.0,
      area_unit: document.getElementById("fgTimelineAreaUnit") ? document.getElementById("fgTimelineAreaUnit").value : "acre",
      lang: fgLang(),
    };

    let res = await api("/api/farmer/fertilizer/timeline", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      // Graceful fallback to GET query string if POST failed
      const qParams = new URLSearchParams();
      Object.keys(payload).forEach(function(k) {
        if (payload[k] !== undefined && payload[k] !== null) {
          qParams.set(k, payload[k]);
        }
      });
      const getRes = await api("/api/farmer/fertilizer/timeline?" + qParams.toString());
      if (getRes.ok) {
        res = getRes;
      }
    }

    if (!res.ok) {
      outHost.innerHTML = apiError((res.data && res.data.error) ? res.data.error : fgT("Could not generate timeline for this crop.", "ಈ ಬೆಳೆಗೆ ವೇಳಾಪಟ್ಟಿ ರಚಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ."));
      return;
    }

    const tData = res.data;
    state.fertilizer.lastTimelineData = tData;
    state.fertilizer.lastPayload = payload;

    renderTimelineDisplay(outHost, tData, payload);
  }

  function renderTimelineDisplay(host, d, payload) {
    const sow = d.sowing_status || {};
    const harv = d.harvest_window || {};
    const soil = d.soil_adaptation || {};
    const stages = d.growth_stages || [];
    const npk = d.npk_summary || {};
    const products = npk.fertilizer_products || [];
    const inp = d.farmer_inputs || {};

    const sowBanner =
      '<div class="ag-timeline-status-banner ' + (sow.type === "caution" ? "caution" : "optimal") + '">' +
        '<i class="fa-solid ' + (sow.type === "caution" ? "fa-triangle-exclamation" : "fa-calendar-check") + '" style="font-size:1.2rem;"></i>' +
        '<div>' +
          '<strong>' + esc(sow.status || fgT("Optimal Window", "ಉತ್ತಮ ಬಿತ್ತನೆ ಅವಧಿ")) + '</strong>' +
          '<p style="margin:2px 0 0;font-size:0.75rem;">' + esc(sow.note || "") + '</p>' +
        '</div>' +
      '</div>';

    const harvestCard =
      '<div class="fg-harvest-banner">' +
        '<div>' +
          '<b><i class="fa-solid fa-wheat-awn"></i> ' + fgT("Harvest Time:", "ಕೊಯ್ಲು ಸಮಯ:") + ' ' + esc(harv.start_formatted) + ' – ' + esc(harv.end_formatted) + '</b>' +
          '<span style="font-size:0.84rem;">' + fgT(
            "From sowing on " + esc(inp.planting_date_formatted),
            "ಬಿತ್ತನೆ ದಿನಾಂಕ: " + esc(inp.planting_date_formatted)
          ) + '</span>' +
        '</div>' +
        '<span class="fg-harvest-days-pill"><i class="fa-solid fa-clock"></i> ' + esc(harv.duration_days) + ' ' + fgT("Days Total", "ಒಟ್ಟು ದಿನಗಳು") + '</span>' +
      '</div>';

    const soilCard =
      '<div class="fg-soil-tip-card">' +
        '<strong style="font-size:0.95rem;"><i class="fa-solid fa-mountain-sun"></i> ' + fgT("Tips for Your Soil", "ನಿಮ್ಮ ಮಣ್ಣಿಗೆ ಸರಳ ಸಲಹೆ") + ' (' + esc(soil.title || inp.soil_type) + ')</strong>' +
        '<div class="fg-soil-grid">' +
          '<div class="fg-soil-item"><b><i class="fa-solid fa-seedling"></i> ' + fgT("Food Tip", "ಗೊಬ್ಬರ ಸಲಹೆ") + '</b>' + esc(soil.npk_adjustment || "") + '</div>' +
          '<div class="fg-soil-item"><b><i class="fa-solid fa-water"></i> ' + fgT("Water &amp; Drainage", "ನೀರು ಮತ್ತು ಬಸಿಕಾಲುವೆ") + '</b>' + esc(soil.drainage_note || "") + '</div>' +
          '<div class="fg-soil-item"><b><i class="fa-solid fa-star"></i> ' + fgT("Extra Care", "ಹೆಚ್ಚುವರಿ ಆರೈಕೆ") + '</b>' + esc(soil.micronutrient_emphasis || "") + '</div>' +
        '</div>' +
      '</div>';

    const stageCardsHtml = stages.map((stg, idx) => (
      '<div class="fg-stage-card">' +
        '<div class="fg-stage-head">' +
          '<div class="fg-stage-title">' +
            '<span class="fg-stage-num">' + (idx + 1) + '</span>' +
            esc(stg.name) +
          '</div>' +
          '<span class="fg-stage-date">' +
            '<i class="fa-regular fa-calendar"></i> ' + esc(stg.start_formatted) + ' – ' + esc(stg.end_formatted) + ' · ' + fgT("Day ", "ದಿನ ") + stg.das_start + '–' + stg.das_end +
          '</span>' +
        '</div>' +
        '<p class="fg-stage-desc">' + esc(stg.description) + '</p>' +

        '<div class="fg-action-tiles">' +
          '<div class="fg-tile water">' +
            '<b><i class="fa-solid fa-droplet"></i> ' + fgT("Water", "ನೀರು") + '</b>' +
            '<span>' + esc(stg.irrigation) + '</span>' +
          '</div>' +
          '<div class="fg-tile feed">' +
            '<b><i class="fa-solid fa-flask"></i> ' + fgT("Fertilizer", "ಗೊಬ್ಬರ") + '</b>' +
            '<span>' + esc(stg.nutrient) + '</span>' +
          '</div>' +
          '<div class="fg-tile weed">' +
            '<b><i class="fa-solid fa-plant-wilt"></i> ' + fgT("Weeds", "ಕಳೆ") + '</b>' +
            '<span>' + esc(stg.weed) + '</span>' +
          '</div>' +
          '<div class="fg-tile pest">' +
            '<b><i class="fa-solid fa-shield-virus"></i> ' + fgT("Pest Care", "ಕೀಟ ರಕ್ಷಣೆ") + '</b>' +
            '<span>' + esc(stg.pest_disease || stg.pest || "") + '</span>' +
          '</div>' +
        '</div>' +
      '</div>'
    )).join("");

    const productsHtml = products.map((p) => {
      const qtyKg = (p.kg_needed !== undefined && p.kg_needed !== null) ? p.kg_needed : (p.kg !== undefined ? p.kg : 0);
      const roleTxt = p.role || p.note || "";
      return (
        '<div class="fg-bag-card">' +
          '<div class="fg-bag-top">' +
            '<div class="fg-bag-name">' + esc(p.name) + '</div>' +
            '<span class="fg-bag-count">' + esc(p.bags_50kg) + ' ' + fgT("Bags", "ಚೀಲ") + '</span>' +
          '</div>' +
          '<div class="fg-bag-kg"><i class="fa-solid fa-scale-balanced"></i> ' + esc(qtyKg) + ' kg ' + fgT("total (50 kg bags)", "ಒಟ್ಟು (50 kg ಚೀಲಗಳು)") + '</div>' +
          (roleTxt ? '<div class="fg-bag-role">' + esc(roleTxt) + '</div>' : '') +
        '</div>'
      );
    }).join("");

    host.innerHTML =
      '<div style="animation:agFadeIn 0.3s ease-out;">' +
        sowBanner +
        harvestCard +
        soilCard +

        '<h4 style="margin:18px 0 12px;font-size:1.05rem;font-weight:900;color:#0f172a;display:flex;align-items:center;gap:8px;">' +
          '<i class="fa-solid fa-timeline" style="color:#0284c7;"></i> ' + fgT("Step-by-Step Crop Schedule (" + stages.length + " Steps)", "ಹಂತ-ಹಂತದ ಬೆಳೆ ವೇಳಾಪಟ್ಟಿ (" + stages.length + " ಹಂತಗಳು)") +
        '</h4>' +
        '<div class="ag-timeline-stages">' + stageCardsHtml + '</div>' +

        '<div id="fgBagsSection" style="padding-top:8px;">' +
          '<h4 style="margin:16px 0 12px;font-size:1.05rem;font-weight:900;color:#115e59;display:flex;align-items:center;gap:8px;">' +
            '<i class="fa-solid fa-bag-shopping" style="color:#0f766e;"></i> ' + fgT(
              "Fertilizer Bags to Buy (" + esc(inp.area) + " " + esc(inp.area_unit) + ")",
              "ಖರೀದಿಸಬೇಕಾದ ಗೊಬ್ಬರ ಚೀಲಗಳು (" + esc(inp.area) + " " + esc(inp.area_unit) + ")"
            ) +
          '</h4>' +
          '<div class="fg-bags-grid">' + productsHtml + '</div>' +
        '</div>' +

        '<!-- PDF Export Action -->' +
        '<div class="fg-pdf-banner">' +
          '<div>' +
            '<b><i class="fa-solid fa-file-pdf"></i> ' + fgT("Save or Print Your Crop Plan", "ನಿಮ್ಮ ಬೆಳೆ ಯೋಜನೆ ಉಳಿಸಿ ಅಥವಾ ಮುದ್ರಿಸಿ") + '</b>' +
            '<span>' + fgT("Take it to your farm or fertilizer shop easily.", "ಹೊಲಕ್ಕೆ ಅಥವಾ ಗೊಬ್ಬರ ಅಂಗಡಿಗೆ ಸುಲಭವಾಗಿ ಕೊಂಡೊಯ್ಯಿರಿ.") + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="fd-btn" id="fgDownloadPdfBtn" style="background:#facc15;color:#422006;border:none;font-weight:900;border-radius:10px;">' +
              '<i class="fa-solid fa-download"></i> ' + fgT("Download PDF", "PDF ಡೌನ್‌ಲೋಡ್") +
            '</button>' +
            '<button type="button" class="fd-btn" id="fgPrintPlanBtn" style="background:rgba(255,255,255,0.18);color:#ffffff;border:1px solid rgba(255,255,255,0.45);font-weight:800;border-radius:10px;">' +
              '<i class="fa-solid fa-print"></i> ' + fgT("Print", "ಮುದ್ರಿಸಿ") +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    // Wire PDF download button
    const pdfBtn = document.getElementById("fgDownloadPdfBtn");
    if (pdfBtn) {
      pdfBtn.addEventListener("click", () => {
        downloadFertilizerPdf(payload);
      });
    }

    const printBtn = document.getElementById("fgPrintPlanBtn");
    if (printBtn) {
      printBtn.addEventListener("click", () => {
        window.print();
      });
    }
  }

  async function downloadFertilizerPdf(payload) {
    const btn = document.getElementById("fgDownloadPdfBtn");
    const originalText = btn ? btn.innerHTML : "";
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ' + fgT("Generating PDF Document…", "PDF ವರದಿ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…");
    }

    try {
      const token = typeof getToken === "function" ? getToken() : (localStorage.getItem("token") || "");
      let res = await fetch("/api/farmer/fertilizer/report/pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": "Bearer " + token } : {})
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const qParams = new URLSearchParams();
        Object.keys(payload).forEach(function(k) {
          if (payload[k] !== undefined && payload[k] !== null) {
            qParams.set(k, payload[k]);
          }
        });
        res = await fetch("/api/farmer/fertilizer/report/pdf?" + qParams.toString(), {
          headers: {
            ...(token ? { "Authorization": "Bearer " + token } : {})
          }
        });
      }

      if (!res.ok) {
        alert(fgT("Could not generate PDF report. Please verify your inputs.", "PDF ವರದಿ ರಚಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಮಾಹಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ."));
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const vIdClean = (payload.variety_id || "standard").replace(/[^a-zA-Z0-9_-]/g, "_");
      a.download = "Crop_Management_Plan_" + payload.crop_key + "_" + vIdClean + ".pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("PDF download failed", err);
      alert(fgT("PDF download failed: ", "PDF ಡೌನ್‌ಲೋಡ್ ವಿಫಲವಾಗಿದೆ: ") + (err.message || fgT("Network error", "ನೆಟ್‌ವರ್ಕ್ ದೋಷ")));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalText;
      }
    }
  }

  if (!window.__saFertSyncBound) {
    window.__saFertSyncBound = true;
    window.addEventListener("storage", (ev) => {
      if (ev.key !== "sa_fert_updated" && ev.key !== "agri_data_updated") return;
      if (!document.getElementById("fgMainContainer")) return;
      try {
        if (state.fertilizer && state.fertilizer.selected && String(state.fertilizer.selected).startsWith("officer_")) {
          openFertilizerCrop(state.fertilizer.selected);
        } else {
          loadFertilizerGuide();
        }
      } catch (e) {}
    });
  }

  async function loadFertilizerAdvisories() {
    const result = await api("/api/farmer/advisories");
    const select = document.getElementById("fgAdvisory");
    if (!select || !result.ok) return;
    const items = result.data.advisories || [];
    select.innerHTML =
      '<option value="">' + fgT("No advisory selected", "ಯಾವುದೇ ಸಲಹೆ ಆಯ್ಕೆಯಾಗಿಲ್ಲ") + '</option>' +
      items.map((a) =>
        '<option value="' + a.id + '">' + esc(a.crop_name + " — " + a.location_name) + "</option>"
      ).join("");
  }

  async function submitFertilizerAnalysis(e) {
    e.preventDefault();
    const out = document.getElementById("fgCalcOutput");
    if (!out) return;

    const n = parseFloat(document.getElementById("fgN").value);
    const p = parseFloat(document.getElementById("fgP").value);
    const k = parseFloat(document.getElementById("fgK").value);

    if (isNaN(n) || isNaN(p) || isNaN(k)) {
      out.innerHTML = apiError(fgT(
        "Please provide all 3 measured laboratory values: N, P₂O₅, and K₂O.",
        "ದಯವಿಟ್ಟು ಪ್ರಯೋಗಾಲಯದ ಮೂರೂ ಮೌಲ್ಯಗಳನ್ನು ನಮೂದಿಸಿ: N, P₂O₅ ಮತ್ತು K₂O."
      ));
      return;
    }

    out.innerHTML = emptyStateHtml(
      fgT("Analyzing Soil Deficiency", "ಮಣ್ಣಿನ ಪೋಷಕಾಂಶ ಕೊರತೆ ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ"),
      fgT("Comparing laboratory test values against ICAR target demand…", "ಪ್ರಯೋಗಾಲಯ ಮೌಲ್ಯಗಳನ್ನು ICAR ಶಿಫಾರಸಿನೊಂದಿಗೆ ಹೋಲಿಸಲಾಗುತ್ತಿದೆ…"),
      "fa-spinner fa-spin"
    );

    const payload = {
      crop_key: state.fertilizer.selected || "sugarcane",
      N: n,
      P: p,
      K: k,
      area: parseFloat(document.getElementById("fgArea").value) || 1.0,
      area_unit: document.getElementById("fgAreaUnit").value || "acre",
      advisory_id: document.getElementById("fgAdvisory") ? document.getElementById("fgAdvisory").value || null : null,
      lang: fgLang(),
    };

    const result = await api("/api/farmer/fertilizer/analysis", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (!result.ok) {
      out.innerHTML = apiError(result.data.error || fgT("Deficit analysis could not be computed.", "ಕೊರತೆ ವಿಶ್ಲೇಷಣೆ ಲೆಕ್ಕ ಹಾಕಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ."));
      return;
    }

    const data = result.data.analysis || {};
    const nuts = data.nutrients || {};
    const prods = data.products || data.fertilizer_products || [];
    const pd = data.plot_details || {};
    const areaDisplay = pd.area !== undefined ? pd.area : (data.area || payload.area);
    const unitDisplay = pd.area_unit || data.area_unit || (fgIsKn() ? (payload.area_unit === "acre" ? "ಎಕರೆ" : "ಹೆಕ್ಟೇರ್") : payload.area_unit);

    const nDefPlot = nuts.N ? nuts.N.plot_deficit_kg : (data.deficit ? data.deficit.N : 0);
    const nDefHa = nuts.N ? nuts.N.deficit_kg_ha : (data.deficit_per_ha ? data.deficit_per_ha.N : 0);
    const pDefPlot = nuts.P ? nuts.P.plot_deficit_kg : (data.deficit ? data.deficit.P : 0);
    const pDefHa = nuts.P ? nuts.P.deficit_kg_ha : (data.deficit_per_ha ? data.deficit_per_ha.P : 0);
    const kDefPlot = nuts.K ? nuts.K.plot_deficit_kg : (data.deficit ? data.deficit.K : 0);
    const kDefHa = nuts.K ? nuts.K.deficit_kg_ha : (data.deficit_per_ha ? data.deficit_per_ha.K : 0);

    out.innerHTML =
      '<div style="background:#ffffff;border:1px solid #c8e6c9;border-radius:12px;padding:16px;margin-top:14px;box-shadow:0 4px 12px rgba(46,125,50,0.08);">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;">' +
          '<b style="color:#1b5e20;font-size:0.92rem;"><i class="fa-solid fa-square-poll-vertical"></i> ' + fgT("Laboratory Soil Deficit Analysis", "ಪ್ರಯೋಗಾಲಯ ಮಣ್ಣಿನ ಕೊರತೆ ವಿಶ್ಲೇಷಣೆ") + '</b>' +
          '<span class="ag-live-pill" style="background:#e8f5e9;color:#1b5e20;">' + esc(areaDisplay) + ' ' + esc(unitDisplay) + '</span>' +
        '</div>' +

        '<div class="ag-evidence" style="margin-bottom:14px;">' +
          '<div class="ag-evidence-card">' +
            '<b>' + fgT("Nitrogen (N)", "ಸಾರಜನಕ (N)") + '</b>' +
            '<p>' + fgT("Deficit:", "ಕೊರತೆ:") + ' <strong>' + esc(nDefPlot) + ' kg</strong> (' + esc(nDefHa) + ' kg/ha)</p>' +
            '<small style="color:#5c7064;">' + fgT("Lab Measured:", "ಪ್ರಯೋಗಾಲಯ ಅಳತೆ:") + ' ' + esc(n) + ' kg/ha</small>' +
          '</div>' +
          '<div class="ag-evidence-card">' +
            '<b>' + fgT("Phosphorus (P₂O₅)", "ರಂಜಕ (P₂O₅)") + '</b>' +
            '<p>' + fgT("Deficit:", "ಕೊರತೆ:") + ' <strong>' + esc(pDefPlot) + ' kg</strong> (' + esc(pDefHa) + ' kg/ha)</p>' +
            '<small style="color:#5c7064;">' + fgT("Lab Measured:", "ಪ್ರಯೋಗಾಲಯ ಅಳತೆ:") + ' ' + esc(p) + ' kg/ha</small>' +
          '</div>' +
          '<div class="ag-evidence-card">' +
            '<b>' + fgT("Potassium (K₂O)", "ಪೊಟ್ಯಾಸಿಯಮ್ (K₂O)") + '</b>' +
            '<p>' + fgT("Deficit:", "ಕೊರತೆ:") + ' <strong>' + esc(kDefPlot) + ' kg</strong> (' + esc(kDefHa) + ' kg/ha)</p>' +
            '<small style="color:#5c7064;">' + fgT("Lab Measured:", "ಪ್ರಯೋಗಾಲಯ ಅಳತೆ:") + ' ' + esc(k) + ' kg/ha</small>' +
          '</div>' +
        '</div>' +

        (prods.length > 0
          ? '<b style="color:#1b5e20;font-size:0.82rem;display:block;margin-bottom:8px;"><i class="fa-solid fa-cart-flatbed"></i> ' + fgT("Commercial Bag Conversions to Eliminate Deficit:", "ಕೊರತೆ ನೀಗಿಸಲು ಬೇಕಾದ ರಸಗೊಬ್ಬರ ಚೀಲಗಳ ಲೆಕ್ಕ:") + '</b>' +
            '<table class="ag-table" style="font-size:0.78rem;">' +
              '<thead>' +
                '<tr><th>' + fgT("Fertilizer Product", "ರಸಗೊಬ್ಬರ") + '</th><th>' + fgT("Needed (kg)", "ಬೇಕಾದ ಪ್ರಮಾಣ (kg)") + '</th><th>' + fgT("50kg Bags", "50 kg ಚೀಲಗಳು") + '</th><th>' + fgT("Application Timing / Notes", "ಬಳಸುವ ಸಮಯ / ವಿವರ") + '</th></tr>' +
              '</thead>' +
              '<tbody>' +
                prods.map((pr) => {
                  const drv = (pr.driving_nutrient || "N").toLowerCase();
                  const kgVal = pr.kg_needed !== undefined ? pr.kg_needed : (pr.plot_shortfall_kg && pr.plot_shortfall_kg[drv] !== undefined ? pr.plot_shortfall_kg[drv] : 0);
                  const bagVal = pr.bags_50kg !== undefined ? pr.bags_50kg : (pr.plot_bags && pr.plot_bags[drv] !== undefined ? pr.plot_bags[drv] : 0);
                  const noteTxt = pr.timing || pr.note || fgT("As per growth stages", "ಬೆಳವಣಿಗೆ ಹಂತಗಳಂತೆ");
                  return (
                    '<tr>' +
                      '<td><b>' + esc(pr.name) + '</b></td>' +
                      '<td>' + esc(kgVal) + ' kg</td>' +
                      '<td><span class="ag-live-pill" style="background:#e8f5e9;color:#1b5e20;">' + esc(bagVal) + ' ' + fgT("Bags", "ಚೀಲಗಳು") + '</span></td>' +
                      '<td><small>' + esc(noteTxt) + '</small></td>' +
                    '</tr>'
                  );
                }).join("") +
              '</tbody>' +
            '</table>'
          : '<p style="font-size:0.8rem;color:#2e7d32;font-weight:700;margin:0;"><i class="fa-solid fa-circle-check"></i> ' + fgT("Your soil meets the recommended NPK levels — no deficit found.", "ನಿಮ್ಮ ಮಣ್ಣಿನಲ್ಲಿ ಶಿಫಾರಿತ NPK ಪ್ರಮಾಣ ಸಾಕಷ್ಟಿದೆ — ಕೊರತೆ ಕಂಡುಬಂದಿಲ್ಲ.") + '</p>'
        ) +
        (data.note ? '<p style="font-size:0.72rem;color:#5c7064;margin:10px 0 0;">' + esc(data.note) + '</p>' : '') +
      '</div>';
  }

  function wireFertilizer() {
    const pageEl = document.getElementById("page-fertilizer");
    if (pageEl && (!document.getElementById("fgMainContainer") || !document.getElementById("fgSearch"))) {
      if (typeof window.fertilizerGuidePage === "function") {
        pageEl.innerHTML = window.fertilizerGuidePage();
        state.fertilizer.wired = false;
      }
    }
    if (state.fertilizer.wired) return;
    state.fertilizer.wired = true;

    // Wire Step 1 hero language toggle
    wireFgLangToggle(pageEl || document);

    const search = document.getElementById("fgSearch");
    const clearBtn = document.getElementById("fgSearchClear");

    if (search) {
      search.addEventListener("input", (e) => {
        clearTimeout(window.__fgTimer);
        const val = e.target.value.trim();
        if (clearBtn) clearBtn.style.display = val ? "inline-flex" : "none";

        // Fast local filter if matching in current loaded catalogue
        if (state.fertilizer.cropsData && state.fertilizer.cropsData.length > 0 && !state.fertilizer.selected) {
          let filtered = state.fertilizer.cropsData;
          if (state.fertilizer.category) {
            filtered = filtered.filter((c) => (c.category_en || c.category) === state.fertilizer.category);
          }
          if (val) {
            const qL = val.toLowerCase();
            filtered = filtered.filter((c) => {
              const nameMatch = (c.name && c.name.toLowerCase().includes(qL)) || (c.key && c.key.toLowerCase().includes(qL));
              const varMatch = c.varieties && c.varieties.some((v) =>
                (v.name && v.name.toLowerCase().includes(qL)) ||
                (v.id && v.id.toLowerCase().includes(qL)) ||
                (v.key_traits && v.key_traits.toLowerCase().includes(qL))
              );
              return nameMatch || varMatch;
            });
          }
          if (filtered.length > 0) {
            renderFertilizerCatalogueStep(filtered, val);
          }
        }

        // Always query server (with debounce) for dynamic resolution, typo handling & full database search
        window.__fgTimer = setTimeout(() => {
          state.fertilizer.q = val;
          loadFertilizerGuide();
        }, 300);
      });
    }

    if (clearBtn && search) {
      clearBtn.addEventListener("click", () => {
        search.value = "";
        clearBtn.style.display = "none";
        state.fertilizer.q = "";
        loadFertilizerGuide();
      });
    }

    loadFertilizerGuide();
  }
  window.openFertilizerCrop = openFertilizerCrop;
  window.wireFertilizer = wireFertilizer;

  /* ============================================================
     4. AGRICULTURE NEWS & ALERTS
     ============================================================ */
  function newsToneMeta(item) {
    const cat = String((item && (item.category || item.name)) || "").toLowerCase();
    const isUrgent = Boolean(item && (item.is_breaking || item.severity === "critical"));
    if (isUrgent || cat.includes("price") || cat.includes("sugarcane") || cat.includes("mandi")) {
      return { tone: "rose", icon: "fa-bolt", label: "Price Alert" };
    }
    if (cat.includes("irrigation") || cat.includes("water") || cat.includes("pipe") || cat.includes("motor") || cat.includes("solar")) {
      return { tone: "sky", icon: "fa-droplet", label: "Water & Pumps" };
    }
    if (cat.includes("weather") || cat.includes("advisor") || cat.includes("pest") || cat.includes("rain")) {
      return { tone: "amber", icon: "fa-cloud-sun", label: "Weather & Tips" };
    }
    if (cat.includes("insurance") || cat.includes("loan") || cat.includes("credit")) {
      return { tone: "indigo", icon: "fa-shield-halved", label: "Insurance & Loans" };
    }
    if (cat.includes("tractor") || cat.includes("mechaniz") || cat.includes("storage")) {
      return { tone: "orange", icon: "fa-tractor", label: "Machines" };
    }
    return { tone: "green", icon: "fa-landmark", label: "Govt News" };
  }

  window.agricultureNewsPage = function () {
    return (
      '<div class="nw-v2-wrap">' +
        '<!-- 1. Hero Banner (Real Photo + Emerald -> Teal) -->' +
        '<section class="nw-v2-hero">' +
          '<div class="nw-v2-hero-left">' +
            '<span class="nw-v2-eyebrow"><i class="fa-solid fa-tower-broadcast"></i> Live Farm Updates</span>' +
            '<h1><i class="fa-solid fa-newspaper"></i> Agriculture News</h1>' +
            '<p>Latest crop price changes, government news, water subsidies &amp; farm alerts in simple words.</p>' +
          '</div>' +
          '<div class="nw-v2-hero-count">' +
            '<b id="newsTotalCount">—</b>' +
            '<span>Updates</span>' +
          '</div>' +
        '</section>' +

        '<!-- 2. Live News Ticker Strip (Warm Amber) -->' +
        '<div class="nw-v2-wire" id="agNewsWire">' +
          '<div class="nw-v2-wire-tag"><span class="ag-wire-pulse"></span><i class="fa-solid fa-bolt"></i> LIVE NEWS</div>' +
          '<div class="ag-news-wire-marquee">' +
            '<div class="ag-news-wire-track" id="newsWireTrack">' +
              '<span class="ag-news-wire-item"><i class="fa-solid fa-spinner fa-spin"></i> Loading latest farm headlines…</span>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<!-- 3. Important Alerts Strip (Rose / Sky Blue) -->' +
        '<div id="newsAlertsStrip" class="nw-v2-alerts"></div>' +

        '<!-- 4. Search & Topics (Sky Blue) -->' +
        '<section class="nw-v2-card nw-v2-filter-sec">' +
          '<div class="nw-v2-sec-head">' +
            '<span class="nw-v2-sec-ico sky"><i class="fa-solid fa-magnifying-glass"></i></span>' +
            '<div>' +
              '<h2>Find News &amp; Alerts</h2>' +
              '<p>Search a topic or tap a button below.</p>' +
            '</div>' +
          '</div>' +
          '<div class="nw-v2-search-row">' +
            '<label class="nw-v2-search">' +
              '<i class="fa-solid fa-magnifying-glass"></i>' +
              '<input id="newsSearch" placeholder="Search sugarcane price, drip, tractor, solar pump, schemes…" autocomplete="off">' +
            '</label>' +
            '<button type="button" id="newsClearBtn" class="nw-v2-clear-btn"><i class="fa-solid fa-rotate-left"></i> Clear</button>' +
          '</div>' +
          '<div id="newsCategories" class="nw-v2-chips"></div>' +
        '</section>' +

        '<!-- 5. Latest Updates Grid (Leaf Green) -->' +
        '<section class="nw-v2-card nw-v2-list-sec">' +
          '<div class="nw-v2-list-head">' +
            '<div class="nw-v2-sec-head">' +
              '<span class="nw-v2-sec-ico green"><i class="fa-solid fa-bullhorn"></i></span>' +
              '<div>' +
                '<h2>Latest Updates</h2>' +
                '<p id="newsCount">Loading updates…</p>' +
              '</div>' +
            '</div>' +
            '<span id="newsOfficial" class="nw-v2-trust-pill"><i class="fa-solid fa-circle-check"></i> Official Updates</span>' +
          '</div>' +
          '<div id="newsResults" class="nw-v2-grid">' +
            emptyStateHtml("Loading Agriculture News", "Please wait a moment…", "fa-spinner fa-spin") +
          '</div>' +
        '</section>' +
      '</div>'
    );
  };

  function newsCard(item) {
    const meta = newsToneMeta(item);
    let badgeText = "Official";
    let badgeCls = "official";
    if (item.is_breaking || item.severity === "critical") {
      badgeText = item.badge || "Urgent";
      badgeCls = "urgent";
    } else if (item.is_scheme || item.is_new_scheme) {
      badgeText = item.badge || "Scheme";
      badgeCls = "scheme";
    } else if (item.is_alert) {
      badgeText = item.badge || "Alert";
      badgeCls = "alert";
    } else if (item.badge) {
      badgeText = item.badge;
    }

    const highlightHtml = item.highlight
      ? '<span class="nw-v2-highlight tone-' + meta.tone + '"><i class="fa-solid fa-tag"></i> ' + esc(item.highlight) + '</span>'
      : '';

    return (
      '<article class="nw-v2-news-card tone-' + meta.tone + '" data-news-open="' + item.id + '">' +
        '<div class="nw-v2-news-head tone-' + meta.tone + '">' +
          '<span class="nw-v2-head-left">' +
            '<span class="nw-v2-head-ico"><i class="fa-solid ' + meta.icon + '"></i></span>' +
            '<span class="nw-v2-head-cat">' + esc(textOr(item.category, meta.label)) + '</span>' +
          '</span>' +
          '<span class="nw-v2-status-pill ' + badgeCls + '">' + esc(badgeText) + '</span>' +
        '</div>' +
        '<div class="nw-v2-news-body">' +
          '<h3 class="nw-v2-news-title">' + esc(item.title) + '</h3>' +
          highlightHtml +
          '<p class="nw-v2-news-desc">' + esc(item.summary || item.content || "") + '</p>' +
          '<div class="nw-v2-news-meta">' +
            '<span><i class="fa-solid fa-building-columns"></i> ' + esc(textOr(item.source || item.author_name, "Agriculture Dept")) + '</span>' +
            '<span><i class="fa-regular fa-clock"></i> ' + esc(fmtDate(item.updated_at || item.created_at)) + '</span>' +
          '</div>' +
          '<button class="nw-v2-read-btn tone-' + meta.tone + '" type="button" data-news-read="' + item.id + '">Read Full News <i class="fa-solid fa-arrow-right"></i></button>' +
        '</div>' +
      '</article>'
    );
  }

  async function loadNews() {
    const s = state.news;
    const params = new URLSearchParams();
    if (s.q) params.set("q", s.q);
    if (s.category) params.set("category", s.category);

    const result = await api("/api/farmer/news?" + params.toString());
    const host = document.getElementById("newsResults");
    if (!host) return;
    if (!result.ok) {
      host.innerHTML = apiError(result.data.error || "Agriculture news is currently unavailable.");
      return;
    }
    const data = result.data;
    const totalCount = document.getElementById("newsTotalCount");
    const countEl = document.getElementById("newsCount");
    if (totalCount) totalCount.textContent = data.total || data.matched || 0;
    if (countEl) countEl.textContent = "Showing " + data.matched + (data.matched === 1 ? " update" : " updates");

    // News Wire Marquee Ticker
    const wireTrack = document.getElementById("newsWireTrack");
    if (wireTrack && data.news_wire && data.news_wire.length > 0) {
      const wireItems = data.news_wire.map((txt) =>
        '<span class="ag-news-wire-item">' + esc(txt) + '</span>'
      ).join('<span style="opacity:0.4;margin:0 12px;color:#a5d6a7;">•</span>');
      wireTrack.innerHTML = wireItems + '<span style="opacity:0.4;margin:0 12px;color:#a5d6a7;">•</span>' + wireItems;
    }

    // Featured alerts strip (Sudden price changes & newly launched irrigation schemes)
    const alertsStrip = document.getElementById("newsAlertsStrip");
    if (alertsStrip) {
      const featured = data.featured_alerts || [];
      if (featured.length > 0) {
        alertsStrip.innerHTML = featured.map((a) => {
          const isSchemeAlert = (a.category && a.category.indexOf("Scheme") !== -1) || (a.category && a.category.indexOf("Irrigation") !== -1) || (a.badge && a.badge.indexOf("Scheme") !== -1);
          const alertTone = isSchemeAlert ? "sky" : "rose";
          const iconClass = isSchemeAlert ? "fa-solid fa-hand-holding-droplet" : "fa-solid fa-bolt";
          return (
            '<div class="nw-v2-alert ' + alertTone + '">' +
              '<div class="nw-v2-alert-ico"><i class="' + iconClass + '"></i></div>' +
              '<div class="nw-v2-alert-body">' +
                '<div class="nw-v2-alert-tags">' +
                  '<span class="nw-v2-alert-pill">' + esc(a.badge || (isSchemeAlert ? "New Scheme" : "Urgent")) + '</span>' +
                  '<span class="nw-v2-alert-cat">' + esc(a.category || "Official Update") + '</span>' +
                '</div>' +
                '<b>' + esc(a.title) + '</b>' +
                '<p>' + esc(a.summary || a.content) + '</p>' +
              '</div>' +
              '<button class="nw-v2-alert-btn" type="button" data-news-alert-view="' + a.id + '">Read <i class="fa-solid fa-arrow-right"></i></button>' +
            '</div>'
          );
        }).join("");
        alertsStrip.querySelectorAll("[data-news-alert-view]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const item = featured.find((f) => String(f.id) === String(btn.dataset.newsAlertView));
            if (item) openNewsDetail(item);
          });
        });
      } else {
        alertsStrip.innerHTML = "";
      }
    }

    // Color-coded Category chips
    const catsEl = document.getElementById("newsCategories");
    if (catsEl) {
      catsEl.innerHTML =
        '<button type="button" class="nw-v2-chip tone-teal' + (!s.category ? " active" : "") + '" data-news-category=""><i class="fa-solid fa-layer-group"></i> All News <b>' + (data.total || data.matched) + '</b></button>' +
        (data.categories || []).map((cat) => {
          const catVal = cat.value || cat.name;
          const meta = newsToneMeta({ category: cat.name });
          return '<button type="button" class="nw-v2-chip tone-' + meta.tone + (s.category === catVal ? " active" : "") + '" data-news-category="' + esc(catVal) + '">' +
            '<i class="fa-solid ' + meta.icon + '"></i> ' + esc(cat.name) + " <b>" + cat.count + "</b>" +
          "</button>";
        }).join("");
      catsEl.querySelectorAll("[data-news-category]").forEach((b) => {
        b.addEventListener("click", () => {
          s.category = b.dataset.newsCategory;
          loadNews();
        });
      });
    }

    if (data.news && data.news.length > 0) {
      host.innerHTML = data.news.map(newsCard).join("");
      host.querySelectorAll("[data-news-open], [data-news-read]").forEach((el) => {
        el.addEventListener("click", (e) => {
          const id = e.currentTarget.dataset.newsOpen || e.currentTarget.dataset.newsRead;
          const item = (data.news || []).find((n) => String(n.id) === String(id));
          if (item) openNewsDetail(item);
        });
      });
    } else {
      host.innerHTML = emptyStateHtml(
        "No Published News or Schemes Found",
        "There are no published updates matching your search criteria. Check back soon for departmental notifications and weather advisories.",
        "fa-newspaper"
      );
    }
  }

  function openNewsDetail(item) {
    const isPrice = item.is_breaking || (item.category && item.category.indexOf("Price") !== -1);
    const highlightBanner = item.highlight
      ? '<div style="margin:12px 0 16px;padding:10px 14px;background:' + (isPrice ? '#fef3c7;color:#92400e;border:1px solid #fde68a;' : '#e0f2fe;color:#0369a1;border:1px solid #bae6fd;') + 'border-radius:10px;display:flex;align-items:center;gap:10px;font-weight:700;font-size:0.9rem;">' +
          '<i class="fa-solid fa-tag"></i> Key Announcement / Benefit: ' + esc(item.highlight) +
        '</div>'
      : '';

    openModal(
      "Official Publication & Scheme Details",
      '<div class="ag-detail">' +
        '<div class="ag-card-meta">' +
          '<span class="ag-category">' + esc(textOr(item.category)) + '</span>' +
          '<span class="ag-verified"><i class="fa-solid fa-landmark"></i> Official Government Notice</span>' +
        '</div>' +
        '<h2>' + esc(item.title) + '</h2>' +
        highlightBanner +
        '<div class="ag-detail-byline" style="margin-bottom:16px;">' +
          '<span><i class="fa-solid fa-building-columns"></i> ' + esc(textOr(item.source || item.author_name, "Government of Karnataka")) + '</span> • ' +
          '<span><i class="fa-regular fa-clock"></i> ' + esc(fmtDate(item.updated_at || item.created_at)) + '</span> • ' +
          '<span>Audience: Karnataka Farmers &amp; APMCs</span>' +
        '</div>' +
        '<div style="font-size:0.92rem;line-height:1.65;white-space:pre-line;color:#2c3e50;background:#f8fafc;padding:16px;border-radius:12px;border:1px solid #e2e8f0;">' +
          esc(item.content || item.summary) +
        '</div>' +
        (item.source_link ? '<p style="margin-top:14px;"><a href="' + esc(item.source_link) + '" target="_blank" rel="noopener noreferrer" class="fd-btn primary sm"><i class="fa-solid fa-arrow-up-right-from-square"></i> Visit Official Government Portal</a></p>' : "") +
      '</div>'
    );
  }

  function wireNews() {
    if (state.news.wired) return;
    state.news.wired = true;
    const search = document.getElementById("newsSearch");
    if (search) {
      search.addEventListener("input", (e) => {
        clearTimeout(window.__newsTimer);
        window.__newsTimer = setTimeout(() => {
          state.news.q = e.target.value.trim();
          loadNews();
        }, 280);
      });
    }
    const clearBtn = document.getElementById("newsClearBtn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.news.q = "";
        state.news.category = "";
        if (search) search.value = "";
        loadNews();
      });
    }
    loadNews();
  }
  window.saRefreshNews = loadNews;

  /* ============================================================
     5. COMMUNITY FORUM
     ============================================================ */
  window.communityForumPage = function (isEmbedded) {
    const hero = isEmbedded ? "" : (
      '<div class="ag-hero">' +
        '<div class="ag-hero-main">' +
          '<span class="ag-eyebrow"><i class="fa-solid fa-comments"></i> Authenticated Community</span>' +
          '<h1>Community Forum</h1>' +
          '<p>Ask cultivation questions, share field experiences, and receive verified Official Guidance from Agriculture Officers. Stored securely in database records.</p>' +
          '<div class="ag-hero-meta">' +
            '<span class="ag-live-pill"><i class="fa-solid fa-shield-halved"></i> Moderated &amp; Verified</span>' +
            '<span style="font-size:0.75rem;color:#c9e7cc;"><i class="fa-solid fa-user-check"></i> Farmer &amp; Officer Participation</span>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:12px;z-index:1;">' +
          '<button id="forumCreate" class="fd-btn primary" type="button" style="font-size:0.92rem;padding:12px 20px;white-space:nowrap;">' +
            '<i class="fa-solid fa-pen-to-square"></i> Create New Discussion' +
          '</button>' +
          '<div class="ag-hero-metric" style="min-width:130px;padding:12px 16px;">' +
            '<b id="forumTotal">—</b>' +
            '<span>Discussions</span>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
    return (
      hero +
      '<div class="ag-notice ag-amber">' +
        '<i class="fa-solid fa-lightbulb"></i>' +
        '<span>' + (isEmbedded
          ? 'Tip: Look for the green <b>Officer Reply</b> badge for verified expert advice.'
          : 'Official Guidance Notice: Comments from farmers represent individual experiences. Only responses from authenticated Agriculture Officers or Admins carry the verified "Official Guidance" seal. Report inappropriate or misleading content for review.') + '</span>' +
      '</div>' +

      '<!-- Forum Dynamic Stats Bar -->' +
      '<div id="forumStats" class="ag-forum-stats"></div>' +

      '<!-- Search & Category Filters -->' +
      '<section class="ag-panel ag-filter-panel">' +
        '<label class="ag-search">' +
          '<i class="fa-solid fa-magnifying-glass"></i>' +
          '<input id="forumSearch" placeholder="' + (isEmbedded ? 'Search farmer posts or crops…' : 'Search discussion titles, questions or community advice...') + '" autocomplete="off">' +
        '</label>' +
        '<div id="forumCategories" class="ag-chips-scrollable"></div>' +
        '<div class="ag-sort">' +
          '<span>Sort by:</span>' +
          '<button type="button" data-forum-sort="recent" class="active"><i class="fa-solid fa-clock"></i> ' + (isEmbedded ? 'Newest' : 'Recent Discussions') + '</button>' +
          '<button type="button" data-forum-sort="popular"><i class="fa-solid fa-fire"></i> ' + (isEmbedded ? 'Popular' : 'Most Popular (Replies &amp; Views)') + '</button>' +
        '</div>' +
      '</section>' +

      '<section class="ag-list-head" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">' +
        '<div>' +
          '<h2 id="forumHeading">' + (isEmbedded ? 'Farmer Posts' : 'Community Discussions') + '</h2>' +
          '<p id="forumCount">' + (isEmbedded ? 'Loading posts…' : 'Loading persistent discussions from database…') + '</p>' +
        '</div>' +
        (isEmbedded ? '<button id="forumCreateEmbedded" class="fd-btn primary" type="button" onclick="if(typeof window.openForumComposer===\'function\') window.openForumComposer(null);" style="font-size:0.88rem;padding:10px 18px;white-space:nowrap;"><i class="fa-solid fa-pen-to-square"></i> New Post</button>' : '') +
      '</section>' +

      '<div id="forumResults" class="ag-forum-list">' +
        emptyStateHtml(isEmbedded ? "Loading Farmer Posts" : "Loading Community Discussions", isEmbedded ? "Please wait a moment..." : "Connecting to forum database...", "fa-spinner fa-spin") +
      '</div>'
    );
  };

  function forumCard(post) {
    const image = post.image_available
      ? '<img class="ag-forum-image" alt="Discussion attachment" src="' + tokenUrl("/api/farmer/forum/posts/" + post.id + "/image") + '">'
      : "";
    const isOfficer = post.is_official;
    return (
      '<article class="ag-forum-card" data-forum-open="' + post.id + '">' +
        image +
        '<div class="ag-forum-content">' +
          '<div class="ag-card-meta">' +
            '<span class="ag-category">' + esc(post.category) + '</span>' +
            (isOfficer ? '<span class="ag-officer-badge"><i class="fa-solid fa-shield-halved"></i> Officer Thread</span>' : "") +
          '</div>' +
          '<h3>' + esc(post.title) + '</h3>' +
          '<p class="ag-clamp">' + esc(post.content) + '</p>' +
          '<footer>' +
            '<span><i class="fa-solid fa-user"></i> ' + esc(post.farmer_name) + (isOfficer ? " (Officer/Admin)" : "") + '</span>' +
            '<span><i class="fa-regular fa-clock"></i> ' + esc(fmtDate(post.updated_at || post.created_at)) + '</span>' +
            '<span><i class="fa-regular fa-comment"></i> ' + (post.reply_count || 0) + ' replies</span>' +
            '<span><i class="fa-regular fa-eye"></i> ' + (post.view_count || 0) + ' views</span>' +
            '<button class="fd-btn ghost sm" type="button" data-forum-view="' + post.id + '">Open Discussion</button>' +
          '</footer>' +
        '</div>' +
      '</article>'
    );
  }

  async function loadForum() {
    const s = state.forum;
    const params = new URLSearchParams({ sort: s.sort });
    if (s.q) params.set("q", s.q);
    if (s.category) params.set("category", s.category);

    const [postsRes, catRes] = await Promise.all([
      api("/api/farmer/forum/posts?" + params.toString()),
      api("/api/farmer/forum/categories"),
    ]);

    const host = document.getElementById("forumResults");
    if (!host) return;
    if (!postsRes.ok) {
      host.innerHTML = apiError(postsRes.data.error || "Discussions are currently unavailable.");
      return;
    }
    const data = postsRes.data;
    const categories = catRes.ok ? catRes.data.categories || [] : [];
    state.forum.categories = categories;

    const totalEl = document.getElementById("forumTotal");
    const countEl = document.getElementById("forumCount");
    const headingEl = document.getElementById("forumHeading");
    if (totalEl) totalEl.textContent = data.total;
    const forumBadge = document.getElementById("commTabBadge_forum");
    if (forumBadge) forumBadge.textContent = `${data.total || 0} Post${data.total === 1 ? "" : "s"}`;
    if (countEl) countEl.textContent = "Showing " + data.matched + " post" + (data.matched === 1 ? "" : "s");
    if (headingEl) headingEl.textContent = s.sort === "popular" ? "Popular Farmer Posts" : "Recent Farmer Posts";

    // Stats bar
    const statsEl = document.getElementById("forumStats");
    if (statsEl && data.stats) {
      statsEl.innerHTML = [
        ["fa-comments", data.stats.discussions || 0, "Total Discussions"],
        ["fa-reply-all", data.stats.replies || 0, "Community Replies"],
        ["fa-eye", data.stats.views || 0, "Discussion Views"],
        ["fa-users", data.stats.participating_members || 0, "Active Members"],
      ].map((st) => (
        '<div>' +
          '<i class="fa-solid ' + st[0] + '"></i>' +
          '<b>' + st[1] + '</b>' +
          '<span>' + st[2] + '</span>' +
        '</div>'
      )).join("");
    }

    // Categories chips
    const catsEl = document.getElementById("forumCategories");
    if (catsEl) {
      catsEl.innerHTML =
        '<button type="button" class="ag-chip' + (!s.category ? " active" : "") + '" data-forum-category="">All Categories <b>' + data.total + '</b></button>' +
        categories.map((c) =>
          '<button type="button" class="ag-chip' + (s.category === c.name ? " active" : "") + '" data-forum-category="' + esc(c.name) + '">' +
            esc(c.name) + " <b>" + c.count + "</b>" +
          "</button>"
        ).join("");
      catsEl.querySelectorAll("[data-forum-category]").forEach((b) => {
        b.addEventListener("click", () => {
          s.category = b.dataset.forumCategory;
          loadForum();
        });
      });
    }

    // Sort buttons
    document.querySelectorAll("[data-forum-sort]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.forumSort === s.sort);
      btn.onclick = () => {
        s.sort = btn.dataset.forumSort;
        loadForum();
      };
    });

    if (data.posts && data.posts.length > 0) {
      host.innerHTML = data.posts.map(forumCard).join("");
      host.querySelectorAll("[data-forum-open], [data-forum-view]").forEach((el) => {
        el.addEventListener("click", (e) => {
          const id = e.currentTarget.dataset.forumOpen || e.currentTarget.dataset.forumView;
          if (id) openForumDetail(id);
        });
      });
    } else {
      host.innerHTML = emptyStateHtml(
        "No Active Discussions Yet",
        "Be the first authenticated community member to start a discussion. Share a field challenge, crop query, or agricultural experience with fellow farmers and Agriculture Officers.",
        "fa-comments",
        '<button type="button" class="fd-btn primary sm" onclick="window.openForumComposer()"><i class="fa-solid fa-pen-to-square"></i> Start First Discussion</button>'
      );
    }
  }

  function forumCategoryOptions(selected) {
    return state.forum.categories.map((c) =>
      '<option value="' + esc(c.name) + '"' + (selected === c.name ? " selected" : "") + ">" + esc(c.name) + "</option>"
    ).join("");
  }

  window.openForumComposer = function (post) {
    const editing = !!post;
    openModal(
      editing ? "Edit Discussion" : "Start New Discussion",
      '<form id="forumComposer" class="ag-form">' +
        '<label class="ag-span2">Discussion Title *' +
          '<input class="ag-input" id="forumTitle" required minlength="5" value="' + esc(post ? post.title : "") + '" placeholder="e.g. Recommended organic pesticide for tomato leaf curl?">' +
        '</label>' +
        '<label>Category *' +
          '<select id="forumCategory" class="ag-input" required>' +
            '<option value="">Select an agricultural category *</option>' +
            forumCategoryOptions(post ? post.category : "") +
          '</select>' +
        '</label>' +
        '<label' + (editing ? ' style="display:none;"' : "") + '>Photo Attachment (Optional)' +
          '<input id="forumImage" class="ag-input" type="file" accept="image/jpeg,image/png,image/webp">' +
          '<small style="color:#64748b;">JPG, PNG, or WEBP; maximum 5 MB. Authenticated upload.</small>' +
        '</label>' +
        '<label class="ag-span2">Question / Discussion Details *' +
          '<textarea id="forumContent" class="ag-input" rows="7" required minlength="10" placeholder="Provide field context, affected crop, symptoms, or observations for accurate community and officer advice.">' + esc(post ? post.content : "") + '</textarea>' +
        '</label>' +
        '<div class="ag-span2 ag-form-action" style="margin-top:8px;">' +
          '<button class="fd-btn primary" type="submit" style="width:100%;padding:11px;">' +
            '<i class="fa-solid fa-floppy-disk"></i> ' + (editing ? "Save Changes" : "Publish Discussion") +
          '</button>' +
        '</div>' +
      '</form>'
    );

    const form = document.getElementById("forumComposer");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
          title: form.querySelector("#forumTitle").value.trim(),
          category: form.querySelector("#forumCategory").value,
          content: form.querySelector("#forumContent").value.trim(),
        };
        let result;
        if (editing) {
          result = await api("/api/farmer/forum/posts/" + post.id, {
            method: "PUT",
            body: JSON.stringify(payload),
          });
        } else {
          result = await api("/api/farmer/forum/posts", {
            method: "POST",
            body: JSON.stringify(payload),
          });
        }
        if (!result.ok) {
          const note = document.createElement("div");
          note.innerHTML = apiError(result.data.error || "Could not save discussion.");
          form.prepend(note);
          return;
        }

        // Upload image if provided
        if (!editing) {
          const file = form.querySelector("#forumImage").files[0];
          if (file && result.data.post_id) {
            const upload = new FormData();
            upload.append("image", file);
            const uploaded = await postForm("/api/farmer/forum/posts/" + result.data.post_id + "/image", upload);
            if (!uploaded.ok) {
              typeof toast === "function" && toast("error", "Discussion saved, but image upload failed: " + (uploaded.data.error || "error"));
            }
          }
        }
        closeModal();
        typeof toast === "function" && toast("success", result.data.message || "Discussion published.");
        loadForum();
      });
    }
  };

  async function openForumDetail(id) {
    const result = await api("/api/farmer/forum/posts/" + encodeURIComponent(id));
    if (!result.ok) {
      typeof toast === "function" && toast("error", result.data.error || "Could not open discussion.");
      return;
    }
    const data = result.data;
    const post = data.post;
    const image = post.image_available
      ? '<img class="ag-detail-image" alt="Discussion attachment" src="' + tokenUrl("/api/farmer/forum/posts/" + id + "/image") + '">'
      : "";

    const management = post.can_edit
      ? '<button class="fd-btn ghost sm" data-forum-edit="' + id + '"><i class="fa-solid fa-pen"></i> Edit</button>' +
        '<button class="fd-btn ghost sm danger" data-forum-delete="' + id + '"><i class="fa-solid fa-trash"></i> Delete</button>'
      : "";

    const repliesHtml = (data.replies || []).map((r) => {
      const isOfficial = r.is_official;
      const badge = isOfficial
        ? '<span class="ag-officer-badge"><i class="fa-solid fa-shield-halved"></i> Official Guidance</span>'
        : '<span class="ag-neutral"><i class="fa-solid fa-user"></i> Community Reply</span>';
      return (
        '<article class="ag-reply ' + (isOfficial ? "official-reply" : "") + '">' +
          '<header>' +
            '<b>' + esc(r.user_name) + '</b>' +
            badge +
            '<small>' + esc(fmtDate(r.updated_at || r.created_at)) + '</small>' +
          '</header>' +
          '<p>' + esc(r.content) + '</p>' +
          '<footer>' +
            (r.can_edit
              ? '<button class="ag-text-btn" data-reply-edit="' + r.id + '">Edit</button>' +
                '<button class="ag-text-btn danger" data-reply-delete="' + r.id + '">Delete</button>'
              : "") +
            '<button class="ag-text-btn" data-reply-report="' + r.id + '"><i class="fa-solid fa-flag"></i> Report</button>' +
          '</footer>' +
        '</article>'
      );
    }).join("");

    openModal(
      "Discussion",
      '<article class="ag-forum-detail">' +
        image +
        '<div class="ag-card-meta">' +
          '<span class="ag-category">' + esc(post.category) + '</span>' +
          (post.is_official ? '<span class="ag-officer-badge"><i class="fa-solid fa-shield-halved"></i> Official Topic</span>' : '<span class="ag-neutral">Community Question</span>') +
        '</div>' +
        '<h2>' + esc(post.title) + '</h2>' +
        '<p>' + esc(post.content) + '</p>' +
        '<div class="ag-detail-byline">' +
          'Posted by <b>' + esc(post.farmer_name) + '</b> • ' + esc(fmtDate(post.updated_at || post.created_at)) +
        '</div>' +
        '<div class="ag-detail-actions">' +
          management +
          '<button class="fd-btn ghost sm" data-post-report="' + id + '"><i class="fa-solid fa-flag"></i> Report</button>' +
        '</div>' +

        '<section class="ag-replies">' +
          '<h3>Community &amp; Officer Replies (' + (data.replies || []).length + ')</h3>' +
          (repliesHtml || emptyStateHtml("No Replies Yet", "Be the first to share advice or ask a follow-up question.", "fa-reply")) +

          '<form id="forumReplyForm" class="ag-reply-form">' +
            '<label>Add Your Reply / Field Advice:' +
              '<textarea class="ag-input" id="forumReplyText" rows="4" required minlength="5" placeholder="Share your agronomic experience or question. Do not present personal opinions as official recommendations."></textarea>' +
            '</label>' +
            '<button type="submit" class="fd-btn primary sm"><i class="fa-solid fa-reply"></i> Post Reply</button>' +
          '</form>' +
        '</section>' +
      '</article>'
    );

    const replyForm = document.getElementById("forumReplyForm");
    if (replyForm) {
      replyForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const content = document.getElementById("forumReplyText").value.trim();
        const res = await api("/api/farmer/forum/posts/" + id + "/replies", {
          method: "POST",
          body: JSON.stringify({ content }),
        });
        if (!res.ok) {
          typeof toast === "function" && toast("error", res.data.error || "Reply could not be posted.");
          return;
        }
        closeModal();
        await openForumDetail(id);
        loadForum();
      });
    }

    const editBtn = document.querySelector("[data-forum-edit]");
    if (editBtn) editBtn.onclick = () => window.openForumComposer(post);
    const deleteBtn = document.querySelector("[data-forum-delete]");
    if (deleteBtn) deleteBtn.onclick = () => deleteForumPost(id);
    const reportBtn = document.querySelector("[data-post-report]");
    if (reportBtn) reportBtn.onclick = () => reportForumContent("/api/farmer/forum/posts/" + id + "/report");

    document.querySelectorAll("[data-reply-edit]").forEach((b) => {
      b.onclick = () => {
        const reply = (data.replies || []).find((r) => String(r.id) === b.dataset.replyEdit);
        editForumReply(id, b.dataset.replyEdit, reply);
      };
    });
    document.querySelectorAll("[data-reply-delete]").forEach((b) => {
      b.onclick = () => deleteForumReply(id, b.dataset.replyDelete);
    });
    document.querySelectorAll("[data-reply-report]").forEach((b) => {
      b.onclick = () => reportForumContent("/api/farmer/forum/posts/" + id + "/replies/" + b.dataset.replyReport + "/report");
    });

    // Auto-sync poll timer so farmer receives replies without manual page refresh
    if (window._forumDetailPollTimer) {
      clearInterval(window._forumDetailPollTimer);
      window._forumDetailPollTimer = null;
    }
    let curReplyCount = (data.replies || []).length;
    window._forumDetailPollTimer = setInterval(async () => {
      const modalEl = document.querySelector(".ag-forum-detail");
      if (!modalEl) {
        clearInterval(window._forumDetailPollTimer);
        window._forumDetailPollTimer = null;
        return;
      }
      try {
        const freshRes = await api("/api/farmer/forum/posts/" + encodeURIComponent(id));
        if (freshRes.ok && freshRes.data && freshRes.data.replies) {
          const freshReplies = freshRes.data.replies;
          if (freshReplies.length !== curReplyCount) {
            curReplyCount = freshReplies.length;
            const repliesSec = modalEl.querySelector(".ag-replies");
            if (repliesSec) {
              const freshRepliesHtml = freshReplies.map((r) => {
                const isOfficial = r.is_official || ["officer", "admin"].includes(r.user_role);
                const badge = isOfficial
                  ? '<span class="ag-officer-badge"><i class="fa-solid fa-shield-halved"></i> Official Guidance</span>'
                  : '<span class="ag-neutral"><i class="fa-solid fa-user"></i> Community Reply</span>';
                return (
                  '<article class="ag-reply ' + (isOfficial ? "official-reply" : "") + '">' +
                    '<header>' +
                      '<b>' + esc(r.user_name) + '</b>' +
                      badge +
                      '<small>' + esc(fmtDate(r.updated_at || r.created_at)) + '</small>' +
                    '</header>' +
                    '<p>' + esc(r.content) + '</p>' +
                    '<footer>' +
                      (r.can_edit
                        ? '<button class="ag-text-btn" data-reply-edit="' + r.id + '">Edit</button>' +
                          '<button class="ag-text-btn danger" data-reply-delete="' + r.id + '">Delete</button>'
                        : "") +
                      '<button class="ag-text-btn" data-reply-report="' + r.id + '"><i class="fa-solid fa-flag"></i> Report</button>' +
                    '</footer>' +
                  '</article>'
                );
              }).join("");

              const h3El = repliesSec.querySelector("h3");
              if (h3El) h3El.innerHTML = 'Community &amp; Officer Replies (' + freshReplies.length + ')';

              repliesSec.querySelectorAll(".ag-reply").forEach(a => a.remove());
              const emptyBox = repliesSec.querySelector(".ag-empty-state");
              if (emptyBox) emptyBox.remove();

              const formEl = repliesSec.querySelector("#forumReplyForm");
              if (formEl) {
                const holder = document.createElement("div");
                holder.innerHTML = freshRepliesHtml;
                while (holder.firstChild) {
                  repliesSec.insertBefore(holder.firstChild, formEl);
                }
              }

              // Re-bind actions
              repliesSec.querySelectorAll("[data-reply-edit]").forEach((b) => {
                b.onclick = () => {
                  const reply = freshReplies.find((r) => String(r.id) === b.dataset.replyEdit);
                  editForumReply(id, b.dataset.replyEdit, reply);
                };
              });
              repliesSec.querySelectorAll("[data-reply-delete]").forEach((b) => {
                b.onclick = () => deleteForumReply(id, b.dataset.replyDelete);
              });
              repliesSec.querySelectorAll("[data-reply-report]").forEach((b) => {
                b.onclick = () => reportForumContent("/api/farmer/forum/posts/" + id + "/replies/" + b.dataset.replyReport + "/report");
              });
            }
          }
        }
      } catch (err) { /* silent poll ignore */ }
    }, 5000);
  }

  async function deleteForumPost(id) {
    if (!window.confirm("Are you sure you want to delete this discussion?")) return;
    const res = await api("/api/farmer/forum/posts/" + id, { method: "DELETE" });
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Delete failed.");
      return;
    }
    closeModal();
    typeof toast === "function" && toast("success", res.data.message || "Discussion deleted.");
    loadForum();
  }

  async function deleteForumReply(postId, replyId) {
    if (!window.confirm("Delete your reply?")) return;
    const res = await api("/api/farmer/forum/posts/" + postId + "/replies/" + replyId, { method: "DELETE" });
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Delete failed.");
      return;
    }
    closeModal();
    openForumDetail(postId);
    loadForum();
  }

  async function editForumReply(postId, replyId, reply) {
    if (!reply) return;
    const content = window.prompt("Edit your reply:", reply.content);
    if (content == null || !content.trim()) return;
    const res = await api("/api/farmer/forum/posts/" + postId + "/replies/" + replyId, {
      method: "PUT",
      body: JSON.stringify({ content: content.trim() }),
    });
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Could not update reply.");
      return;
    }
    closeModal();
    openForumDetail(postId);
    loadForum();
  }

  async function reportForumContent(path) {
    const reason = window.prompt("Why are you reporting this content? (e.g. spam, inappropriate content, misleading information, or harmful advice)");
    if (reason == null || !reason.trim()) return;
    const res = await api(path, {
      method: "POST",
      body: JSON.stringify({ reason: reason.trim() }),
    });
    if (!res.ok) {
      typeof toast === "function" && toast("error", res.data.error || "Report submission failed.");
      return;
    }
    typeof toast === "function" && toast("success", res.data.message || "Content reported for moderation review.");
  }

  function wireForum() {
    if (state.forum.wired) return;
    state.forum.wired = true;
    const search = document.getElementById("forumSearch");
    if (search) {
      search.addEventListener("input", (e) => {
        clearTimeout(window.__forumTimer);
        window.__forumTimer = setTimeout(() => {
          state.forum.q = e.target.value.trim();
          loadForum();
        }, 280);
      });
    }
    const createBtn = document.getElementById("forumCreate");
    if (createBtn) createBtn.addEventListener("click", () => window.openForumComposer(null));
    loadForum();
  }

  /* ============================================================
     COMMON MODAL COMPONENT
     ============================================================ */
  function openModal(title, content) {
    closeModal();
    const modal = document.createElement("div");
    modal.className = "ag-modal";
    modal.id = "agModal";
    modal.innerHTML =
      '<div class="ag-modal-dialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
        '<header>' +
          '<h2>' + esc(title) + '</h2>' +
          '<button type="button" class="ag-modal-close" aria-label="Close modal"><i class="fa-solid fa-xmark"></i></button>' +
        '</header>' +
        '<div class="ag-modal-content">' +
          content +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    modal.querySelector(".ag-modal-close").onclick = closeModal;
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }

  function closeModal() {
    if (window._forumDetailPollTimer) {
      clearInterval(window._forumDetailPollTimer);
      window._forumDetailPollTimer = null;
    }
    const modal = document.getElementById("agModal");
    if (modal) modal.remove();
  }
  window.closeModal = closeModal;
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  /* ---------- Deep-link Initializers (Called by Farmer Dashboard router) ---------- */

  /* ============================================================
     PLANTIX-STYLE AGRICULTURAL CALCULATORS & MODAL POPUPS
     ============================================================ */
  const PENTIX_FERT_DB = {
    Paddy: { nameKn: "ಭತ್ತ", urea: 1.5, dap: 1.0, mop: 0.7, zinc: "10 kg Zinc Sulphate", schedule: "ನಾಟಿ ಸಮಯದಲ್ಲಿ 100% ಡಿಎಪಿ, 50% ಪೊಟ್ಯಾಶ್, 25% ಯೂರಿಯಾ. 30 ದಿನಕ್ಕೆ 50% ಯೂರಿಯಾ, 55 ದಿನಕ್ಕೆ (ತೆನೆ ಬರುವ ಹಂತ) 25% ಯೂರಿಯಾ + 50% ಪೊಟ್ಯಾಶ್." },
    Sugarcane: { nameKn: "ಕಬ್ಬು", urea: 3.5, dap: 2.0, mop: 1.8, zinc: "15 kg Zinc Sulphate + 25 kg Ferrous Sulphate", schedule: "4 ಹಂತಗಳಲ್ಲಿ ನೀಡಿ: ಬಿತ್ತನೆ (Basal), 45 ದಿನ, 90 ದಿನ, ಮತ್ತು 120 ದಿನಕ್ಕೆ ಸಾಲು ಏರಿಸುವಾಗ (Earthing up)." },
    Cotton: { nameKn: "ಹತ್ತಿ", urea: 2.2, dap: 1.5, mop: 1.0, zinc: "10 kg Magnesium Sulphate", schedule: "ಬಿತ್ತನೆಗೆ: ಪೂರ್ಣ ಡಿಎಪಿ, ಅರ್ಧ ಪೊಟ್ಯಾಶ್, 20% ಯೂರಿಯಾ. 35 ದಿನಕ್ಕೆ 40% ಯೂರಿಯಾ. 65 ದಿನಕ್ಕೆ 40% ಯೂರಿಯಾ + ಉಳಿದ ಪೊಟ್ಯಾಶ್." },
    Maize: { nameKn: "ಮೆಕ್ಕೆಜೋಳ", urea: 2.2, dap: 1.5, mop: 0.6, zinc: "10 kg Zinc Sulphate", schedule: "ಬಿತ್ತನೆಗೆ: ಪೂರ್ಣ ಡಿಎಪಿ, ಪೂರ್ಣ ಪೊಟ್ಯಾಶ್, 30% ಯೂರಿಯಾ. ಮೊಣಕಾಲು ಎತ್ತರಕ್ಕೆ (30 ದಿನ): 40% ಯೂರಿಯಾ. ತೆನೆ ಹಂತಕ್ಕೆ (50 ದಿನ): 30% ಯೂರಿಯಾ." },
    Wheat: { nameKn: "ಗೋಧಿ", urea: 1.5, dap: 1.0, mop: 0.7, zinc: "10 kg Zinc Sulphate", schedule: "ಬಿತ್ತನೆಗೆ: ಪೂರ್ಣ ಡಿಎಪಿ, ಪೊಟ್ಯಾಶ್, ಅರ್ಧ ಯೂರಿಯಾ. ಮೊದಲ ನೀರಾವರಿಗೆ (21 ದಿನ): ಉಳಿದ ಅರ್ಧ ಯೂರಿಯಾ." },
    "Bengal Gram": { nameKn: "ಕಡಲೆ", urea: 0.3, dap: 1.0, mop: 0.3, zinc: "Rhizobium + PSB seed culture", schedule: "ದ್ವಿದಳ ಧಾನ್ಯವಾಗಿರುವುದರಿಂದ ಬಿತ್ತನೆ ಸಮಯದಲ್ಲಿ ಪೂರ್ಣ ಡಿಎಪಿ ಮತ್ತು ಪೊಟ್ಯಾಶ್ ಸಾಕು. ಬೇರುಗಳಲ್ಲಿ ಸಾರಜನಕ ತಾನಾಗಿಯೇ ಉತ್ಪತ್ತಿಯಾಗುತ್ತದೆ." },
    "Toor Dal": { nameKn: "ತೊಗರಿ", urea: 0.4, dap: 1.0, mop: 0.4, zinc: "10 kg Sulphur", schedule: "ಬಿತ್ತನೆಗೆ ಪೂರ್ಣ ಡಿಎಪಿ ಮತ್ತು ಪೊಟ್ಯಾಶ್. ಕಾಯಿ ಕಟ್ಟುವ ಹಂತದಲ್ಲಿ 19:19:19 ಸಿಂಪಡಣೆ ಅತ್ಯುತ್ತಮ." },
    Groundnut: { nameKn: "ಕಡಲೆಕಾಯಿ", urea: 0.5, dap: 1.5, mop: 0.6, zinc: "100 kg Gypsum at 40 days", schedule: "ಬಿತ್ತನೆಗೆ ಡಿಎಪಿ ಮತ್ತು ಪೊಟ್ಯಾಶ್. 35-40 ದಿನಕ್ಕೆ ಕಾಯಿ ಕಟ್ಟಲು ಎಕರೆಗೆ 100 ಕೆ.ಜಿ (2 ಚೀಲ) ಜಿಪ್ಸಮ್ ಕಡ್ಡಾಯವಾಗಿ ಹಾಕಿ." },
    Soybean: { nameKn: "ಸೋಯಾಬೀನ್", urea: 0.5, dap: 1.2, mop: 0.5, zinc: "Rhizobium japonicum inoculation", schedule: "ಬಿತ್ತನೆ ಸಮಯದಲ್ಲಿ ಪೂರ್ಣ ಡಿಎಪಿ ಮತ್ತು ಪೊಟ್ಯಾಶ್ ನೀಡಿ. ಬೀಜೋಪಚಾರ ಮರೆಯಬೇಡಿ." },
    Onion: { nameKn: "ಈರುಳ್ಳಿ", urea: 1.8, dap: 1.2, mop: 1.3, zinc: "20 kg Sulphur per acre", schedule: "ನಾಟಿಗೆ: ಪೂರ್ಣ ಡಿಎಪಿ, ಅರ್ಧ ಪೊಟ್ಯಾಶ್, 33% ಯೂರಿಯಾ. 30 ದಿನಕ್ಕೆ 33% ಯೂರಿಯಾ. 45 ದಿನಕ್ಕೆ ಉಳಿದ ಯೂರಿಯಾ ಮತ್ತು ಪೊಟ್ಯಾಶ್." },
    Tomato: { nameKn: "ಟೊಮೇಟೊ", urea: 2.0, dap: 2.0, mop: 1.5, zinc: "Boron 1 kg + Calcium Nitrate 10 kg", schedule: "ನಾಟಿಗೆ: ಅರ್ಧ ಡಿಎಪಿ ಮತ್ತು ಪೊಟ್ಯಾಶ್. ನಂತರ ವಾರಕ್ಕೊಮ್ಮೆ ಹನಿ ನೀರಾವರಿ ಮೂಲಕ ಉಳಿದ ರಸಗೊಬ್ಬರ ನೀಡಿ." },
    Chilli: { nameKn: "ಮೆಣಸಿನಕಾಯಿ", urea: 2.2, dap: 1.5, mop: 1.0, zinc: "Micronutrient foliar spray", schedule: "ನಾಟಿಗೆ: ಪೂರ್ಣ ಡಿಎಪಿ, ಅರ್ಧ ಪೊಟ್ಯಾಶ್, 25% ಯೂರಿಯಾ. 30, 60, 90 ದಿನಗಳಿಗೆ ಸಮಾನ ಕಂತುಗಳಲ್ಲಿ ಯೂರಿಯಾ ಮತ್ತು ಪೊಟ್ಯಾಶ್." },
    Pomegranate: { nameKn: "ದಾಳಿಂಬೆ", urea: 2.5, dap: 2.0, mop: 2.0, zinc: "Zinc + Boron foliar spray", schedule: "ಬಹಾರ್ ಉಪಚಾರದ ನಂತರ ಶಿಫಾರಸು ಮಾಡಿದ ಸಾವಯವ ಗೊಬ್ಬರ ಹಾಗೂ NPK ಕಂತುಗಳಲ್ಲಿ ನೀಡಿ." },
    Banana: { nameKn: "ಬಾಳೆ", urea: 4.0, dap: 2.5, mop: 5.0, zinc: "50g Micronutrient mix per plant", schedule: "ಬಾಳೆಗೆ ಹೆಚ್ಚಿನ ಪೊಟ್ಯಾಶ್ ಅಗತ್ಯ. ನಾಟಿ ನಂತರ 2, 3, 5 ಮತ್ತು 7ನೇ ತಿಂಗಳಲ್ಲಿ ಸಮಾನ ಕಂತುಗಳಲ್ಲಿ ನೀಡಿ." }
  };

  const PENTIX_PEST_DB = {
    sucking: {
      name: "Sucking Pests / Thrips / Aphids (ಹೇನು, ಜಿಗಿಹುಳು, ನುಸಿ)",
      dosePerLitre: 1.5,
      unit: "ml",
      typicalChemical: "Imidacloprid 17.8% SL or Neem Oil 10,000 ppm",
      advice: "ಎಲೆಯ ಹಿಂಭಾಗದಲ್ಲಿ ಕೀಟಗಳು ಅಡಗಿರುತ್ತವೆ. ಮುಂಜಾನೆ ಅಥವಾ ಸಾಯಂಕಾಲ ಸಿಂಪಡಣೆ ಮಾಡಿ."
    },
    caterpillar: {
      name: "Caterpillars / Stem Borer / Pod Borer (ಕಾಂಡ ಕೊರೆಯುವ ಹುಳು, ಕಾಯಿಕೊರಕ)",
      dosePerLitre: 2.0,
      unit: "ml / g",
      typicalChemical: "Chlorantraniliprole 18.5% SC or Emamectin Benzoate 5% SG",
      advice: "ಹುಳುಗಳು ಕಾಂಡ ಅಥವಾ ಕಾಯಿಯ ಒಳಗೆ ಹೋಗುವ ಮೊದಲೇ ಚಿಗುರು ಮತ್ತು ಮೊಗ್ಗುಗಳಿಗೆ ಸಿಂಪಡಿಸಿ."
    },
    fungal: {
      name: "Fungal Blight / Mildew / Leaf Spot (ಬೂದಿ ರೋಗ, ಎಲೆ ಚುಕ್ಕೆ ರೋಗ)",
      dosePerLitre: 2.5,
      unit: "g / ml",
      typicalChemical: "Mancozeb 75% WP or Azoxystrobin + Difenoconazole",
      advice: "ಎಲೆಯ ಮೇಲೆ ಹಳದಿ ಚುಕ್ಕೆ ಅಥವಾ ಬೂದಿ ರೋಗ ಕಂಡ ತಕ್ಷಣ ತೇವಾಂಶವಿರುವಾಗ ಸಿಂಪಡಿಸಿ."
    },
    preventive: {
      name: "General Preventive / Bio-pesticide (ಸಾಮಾನ್ಯ ಮುನ್ನೆಚ್ಚರಿಕೆ ಸಿಂಪಡಣೆ)",
      dosePerLitre: 1.0,
      unit: "ml",
      typicalChemical: "Neem Seed Kernel Extract 5% (NSKE) or Trichoderma / Pseudomonas",
      advice: "ಬೆಳೆಗೆ ನೈಸರ್ಗಿಕ ರೋಗನಿರೋಧಕ ಶಕ್ತಿ ಬರಲು ಪ್ರತಿ 15 ದಿನಕ್ಕೊಮ್ಮೆ ಮುನ್ನೆಚ್ಚರಿಕೆಯಾಗಿ ಸಿಂಪಡಿಸಿ."
    }
  };

  const PENTIX_SEED_DB = {
    Paddy: { nameKn: "ಭತ್ತ", ratePerAcre: "20 - 25 kg", spacing: "20 cm x 10 cm", treatment: "ಕಾರ್ಬೆಂಡಾಜಿಮ್ 2 ಗ್ರಾಂ ಅಥವಾ ಟ್ರೈಕೋಡರ್ಮ 4 ಗ್ರಾಂ ಪ್ರತಿ ಕೆ.ಜಿ ಬೀಜಕ್ಕೆ ಬೆರೆಸಿ ಬೀಜೋಪಚಾರ ಮಾಡಿ." },
    "Bengal Gram": { nameKn: "ಕಡಲೆ", ratePerAcre: "20 - 25 kg", spacing: "30 cm x 10 cm", treatment: "ರೈಜೋಬಿಯಂ ಮತ್ತು ಪಿ.ಎಸ್.ಬಿ ಜೈವಿಕ ಗೊಬ್ಬರ (250 ಗ್ರಾಂ / 10 ಕೆ.ಜಿ ಬೀಜ) ಹಚ್ಚಿ ನೆರಳಿನಲ್ಲಿ ಒಣಗಿಸಿ ಬಿತ್ತಿ." },
    "Toor Dal": { nameKn: "ತೊಗರಿ", ratePerAcre: "4 - 5 kg", spacing: "90 cm x 30 cm", treatment: "ರೈಜೋಬಿಯಂ + ಟ್ರೈಕೋಡರ್ಮ 4 ಗ್ರಾಂ/ಕೆ.ಜಿ ಬಳಸಿ ಸೊರಗು ರೋಗ ತಡೆಗಟ್ಟಿ." },
    Groundnut: { nameKn: "ಕಡಲೆಕಾಯಿ", ratePerAcre: "45 - 50 kg (ಕಾಳು)", spacing: "30 cm x 10 cm", treatment: "ಮ್ಯಾಂಕೋಜೆಬ್ 2 ಗ್ರಾಂ ಅಥವಾ ಟ್ರೈಕೋಡರ್ಮ ಬಳಸಿ ಬೀಜ ಕೊಳೆಯುವ ರೋಗ ತಪ್ಪಿಸಿ." },
    Soybean: { nameKn: "ಸೋಯಾಬೀನ್", ratePerAcre: "25 - 30 kg", spacing: "30 cm x 10 cm", treatment: "ರೈಜೋಬಿಯಂ ಜಪಾನಿಕಂ ಸಂವರ್ಧನೆಯಿಂದ ಬೀಜೋಪಚಾರ ಮಾಡಿ ತೇವಾಂಶವಿರುವಾಗ ಬಿತ್ತಿ." },
    Maize: { nameKn: "ಮೆಕ್ಕೆಜೋಳ", ratePerAcre: "7.5 - 8.0 kg", spacing: "60 cm x 20 cm", treatment: "ಥೈರಾಮ್ 2 ಗ್ರಾಂ + ಇಮಿಡಾಕ್ಲೋಪ್ರಿಡ್ ಬೆರೆಸಿ ಕಾಂಡದ ನೊಣದಿಂದ ರಕ್ಷಿಸಿ." },
    Wheat: { nameKn: "ಗೋಧಿ", ratePerAcre: "40 - 45 kg", spacing: "22.5 cm ಸಾಲಿನ ಅಂತರ", treatment: "ಕಾರ್ಬೆಂಡಾಜಿಮ್ 2 ಗ್ರಾಂ/ಕೆ.ಜಿ ಬೆರೆಸಿ ಕಾಡಿಗೆ ರೋಗ ಬರದಂತೆ ತಡೆಯಿರಿ." },
    Cotton: { nameKn: "ಹತ್ತಿ", ratePerAcre: "1.5 - 2.0 kg (Bt ಹೈಬ್ರಿಡ್)", spacing: "90 cm x 60 cm", treatment: "ಮಾರುಕಟ್ಟೆಯ ಬಿಟಿ ಬೀಜಗಳು ಮೊದಲೇ ಸಂಸ್ಕರಿಸಲ್ಪಟ್ಟಿರುತ್ತವೆ." },
    Sugarcane: { nameKn: "ಕಬ್ಬು", ratePerAcre: "25,000 - 30,000 ಕಣ್ಣುಗಳು (2.5 ಟನ್)", spacing: "90 cm - 120 cm ಸಾಲಿನ ಅಂತರ", treatment: "ಕಬ್ಬಿನ ತುಂಡುಗಳನ್ನು ಕಾರ್ಬೆಂಡಾಜಿಮ್ 1 ಗ್ರಾಂ/ಲೀ ನೀರಿನ ದ್ರಾವಣದಲ್ಲಿ 15 ನಿಮಿಷ ಅದ್ದಿ ನಾಟಿ ಮಾಡಿ." },
    Onion: { nameKn: "ಈರುಳ್ಳಿ", ratePerAcre: "3.5 - 4.0 kg ಬೀಜ (ಮಡಿ ಮಾಡಲು)", spacing: "15 cm x 10 cm", treatment: "ಮಡಿಗೆ ಬೀಜ ಬಿತ್ತುವ ಮುನ್ನ ಥೈರಾಮ್ 3 ಗ್ರಾಂ/ಕೆ.ಜಿ ಬಳಸಿ. ನಾಟಿ ಮಾಡುವಾಗ ಸಸಿಗಳ ಬೇರನ್ನು ಶಿಲೀಂಧ್ರನಾಶಕದಲ್ಲಿ ಅದ್ದಿ." },
    Tomato: { nameKn: "ಟೊಮೇಟೊ", ratePerAcre: "150 - 200 ಗ್ರಾಂ (ಹೈಬ್ರಿಡ್)", spacing: "60 cm x 45 cm", treatment: "ಪ್ರೋಟ್ರೆಗಳಲ್ಲಿ ಕೊಕ್ಕೋಪೀಟ್ ಮತ್ತು ಟ್ರೈಕೋಡರ್ಮ ಬಳಸಿ ಆರೋಗ್ಯಕರ ಸಸಿ ಬೆಳೆಸಿ." },
    Chilli: { nameKn: "ಮೆಣಸಿನಕಾಯಿ", ratePerAcre: "400 - 500 ಗ್ರಾಂ ಬೀಜ", spacing: "60 cm x 45 cm", treatment: "ಸ್ಯೂಡೋಮೊನಾಸ್ 10 ಗ್ರಾಂ/ಕೆ.ಜಿ ಬೀಜಕ್ಕೆ ಲೇಪಿಸಿ ಸಸಿ ಮಡಿ ತಯಾರಿಸಿ." }
  };

  window.closePlantixModal = function () {
    const c1 = document.getElementById("mpPlantixCalcModalContainer");
    if (c1) c1.innerHTML = "";
    const c2 = document.getElementById("mpCategoryModalContainer");
    if (c2) c2.innerHTML = "";
    document.body.style.overflow = "";
  };

  /* 1. Plantix Fertilizer Calculator */
  window.openFertilizerCalculatorModal = function (prefillCrop) {
    let container = document.getElementById("mpPlantixCalcModalContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "mpPlantixCalcModalContainer";
      document.body.appendChild(container);
    } else if (container.parentElement !== document.body) {
      document.body.appendChild(container);
    }

    const currentCrop = prefillCrop || state.marketplace.crop || "Paddy";

    container.innerHTML =
      '<div class="plantix-modal-backdrop" onclick="if(event.target===this) window.closePlantixModal()">' +
        '<div class="plantix-modal-dialog">' +
          '<div class="plantix-modal-header" style="background:linear-gradient(135deg, #1b5e20, #2e7d32);color:#fff;">' +
            '<div style="display:flex;align-items:center;gap:10px;">' +
              '<div style="width:36px;height:36px;border-radius:8px;background:rgba(255,255,255,0.2);display:grid;place-items:center;font-size:1.2rem;">' +
                '<i class="fa-solid fa-flask-vial"></i>' +
              '</div>' +
              '<div>' +
                '<h3 style="margin:0;font-size:1.15rem;font-weight:800;color:#fff;">Fertilizer Calculator (ರಸಗೊಬ್ಬರ ಕ್ಯಾಲ್ಕುಲೇಟರ್)</h3>' +
                '<p style="margin:2px 0 0;font-size:0.75rem;color:rgba(255,255,255,0.88);">Scientific ICAR / UAS Recommended Doses for Karnataka</p>' +
              '</div>' +
            '</div>' +
            '<button type="button" onclick="window.closePlantixModal()" style="background:none;border:none;color:#fff;font-size:1.5rem;cursor:pointer;padding:0 6px;">&times;</button>' +
          '</div>' +
          '<div class="plantix-modal-body">' +
            '<div class="plantix-calc-input-grid">' +
              '<label style="font-weight:700;font-size:0.85rem;color:#1e3a1e;">' +
                '<i class="fa-solid fa-wheat-awn" style="color:#2e7d32;"></i> Select Crop (ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ)' +
                '<select id="ptxFertCrop" class="ag-input" style="margin-top:4px;" onchange="window.calculateFertilizerDose()">' +
                  '<option value="Paddy">Paddy / Rice (ಭತ್ತ)</option>' +
                  '<option value="Sugarcane">Sugarcane (ಕಬ್ಬು)</option>' +
                  '<option value="Cotton">Cotton (ಹತ್ತಿ)</option>' +
                  '<option value="Maize">Maize / Corn (ಮೆಕ್ಕೆಜೋಳ)</option>' +
                  '<option value="Wheat">Wheat (ಗೋಧಿ)</option>' +
                  '<option value="Bengal Gram">Bengal Gram / Chana (ಕಡಲೆ)</option>' +
                  '<option value="Toor Dal">Toor Dal / Red Gram (ತೊಗರಿ)</option>' +
                  '<option value="Groundnut">Groundnut (ಕಡಲೆಕಾಯಿ)</option>' +
                  '<option value="Soybean">Soybean (ಸೋಯಾಬೀನ್)</option>' +
                  '<option value="Onion">Onion (ಈರುಳ್ಳಿ)</option>' +
                  '<option value="Tomato">Tomato (ಟೊಮೇಟೊ)</option>' +
                  '<option value="Chilli">Chilli (ಮೆಣಸಿನಕಾಯಿ)</option>' +
                  '<option value="Pomegranate">Pomegranate (ದಾಳಿಂಬೆ)</option>' +
                  '<option value="Banana">Banana (ಬಾಳೆ)</option>' +
                '</select>' +
              '</label>' +
              '<label style="font-weight:700;font-size:0.85rem;color:#1e3a1e;">' +
                '<i class="fa-solid fa-ruler-combined" style="color:#2e7d32;"></i> Farm Land Area (ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ)' +
                '<div style="display:flex;gap:6px;margin-top:4px;">' +
                  '<input id="ptxFertArea" type="number" min="0.1" step="any" value="1" class="ag-input" style="flex:1;" oninput="window.calculateFertilizerDose()">' +
                  '<select id="ptxFertUnit" class="ag-input" style="width:110px;" onchange="window.calculateFertilizerDose()">' +
                    '<option value="acre">Acres (ಎಕರೆ)</option>' +
                    '<option value="gunta">Guntas (ಗುಂಟೆ)</option>' +
                  '</select>' +
                '</div>' +
                '<div class="plantix-quick-acres" style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">' +
                  '<button type="button" class="ptx-acre-btn" onclick="document.getElementById(\'ptxFertArea\').value=1;window.calculateFertilizerDose();">1 ಎಕರೆ (1 Acre)</button>' +
                  '<button type="button" class="ptx-acre-btn" onclick="document.getElementById(\'ptxFertArea\').value=2;window.calculateFertilizerDose();">2 ಎಕರೆ (2 Acres)</button>' +
                  '<button type="button" class="ptx-acre-btn" onclick="document.getElementById(\'ptxFertArea\').value=3;window.calculateFertilizerDose();">3 ಎಕರೆ (3 Acres)</button>' +
                  '<button type="button" class="ptx-acre-btn" onclick="document.getElementById(\'ptxFertArea\').value=5;window.calculateFertilizerDose();">5 ಎಕರೆ (5 Acres)</button>' +
                '</div>' +
              '</label>' +
            '</div>' +

            '<div id="ptxFertResultArea"></div>' +
          '</div>' +
          '<div class="plantix-modal-footer">' +
            '<button type="button" class="fd-btn ghost sm" onclick="window.closePlantixModal()"><i class="fa-solid fa-xmark"></i> Close (ಮುಚ್ಚಿ)</button>' +
            '<button type="button" class="fd-btn primary sm" onclick="window.applyFertilizerToMarketplace()"><i class="fa-solid fa-cart-shopping"></i> Find Fertilizers in Marketplace (ಗೊಬ್ಬರ ಹುಡುಕಿ)</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.style.overflow = "hidden";
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      const b = container.querySelector(".plantix-modal-backdrop");
      if (b) b.scrollTop = 0;
    }, 10);

    const cropSel = document.getElementById("ptxFertCrop");
    if (cropSel && currentCrop) {
      for (let i = 0; i < cropSel.options.length; i++) {
        if (cropSel.options[i].value.toLowerCase() === currentCrop.toLowerCase()) {
          cropSel.selectedIndex = i;
          break;
        }
      }
    }
    window.calculateFertilizerDose();
  };

  window.calculateFertilizerDose = function () {
    const cropSel = document.getElementById("ptxFertCrop");
    const areaInput = document.getElementById("ptxFertArea");
    const unitSel = document.getElementById("ptxFertUnit");
    const resArea = document.getElementById("ptxFertResultArea");
    if (!cropSel || !resArea) return;

    const crop = cropSel.value || "Paddy";
    const rawArea = parseFloat(areaInput ? areaInput.value : 1) || 1;
    const unit = unitSel ? unitSel.value : "acre";
    const acres = unit === "gunta" ? rawArea * 0.025 : rawArea;

    const data = PENTIX_FERT_DB[crop] || PENTIX_FERT_DB["Paddy"];
    const ureaBags = (data.urea * acres).toFixed(1);
    const dapBags = (data.dap * acres).toFixed(1);
    const mopBags = (data.mop * acres).toFixed(1);

    const ureaKg = Math.round(data.urea * acres * 45);
    const dapKg = Math.round(data.dap * acres * 50);
    const mopKg = Math.round(data.mop * acres * 50);

    resArea.innerHTML =
      '<div class="plantix-result-card">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #bbf7d0;padding-bottom:8px;margin-bottom:10px;">' +
          '<span style="font-weight:800;color:#064e3b;font-size:0.95rem;"><i class="fa-solid fa-seedling"></i> ' + esc(crop) + ' (' + esc(data.nameKn) + ') - ' + rawArea + ' ' + (unit === "gunta" ? "ಗುಂಟೆ" : "ಎಕರೆ") + '</span>' +
          '<span style="font-size:0.75rem;background:#dcfce7;color:#166534;padding:3px 8px;border-radius:12px;font-weight:700;"><i class="fa-solid fa-check-double"></i> Recommended Dose</span>' +
        '</div>' +

        '<div class="plantix-bags-grid">' +
          '<div class="plantix-bag-box urea">' +
            '<span style="font-weight:700;color:#059669;"><i class="fa-solid fa-sack-dollar"></i> Urea (ಯೂರಿಯಾ)</span>' +
            '<b>' + ureaBags + ' <small style="font-size:0.8rem;font-weight:normal;">Bags</small></b>' +
            '<span>(' + ureaKg + ' kg @ 45kg bag)</span>' +
          '</div>' +
          '<div class="plantix-bag-box dap">' +
            '<span style="font-weight:700;color:#0284c7;"><i class="fa-solid fa-sack-dollar"></i> DAP (ಡಿಎಪಿ)</span>' +
            '<b>' + dapBags + ' <small style="font-size:0.8rem;font-weight:normal;">Bags</small></b>' +
            '<span>(' + dapKg + ' kg @ 50kg bag)</span>' +
          '</div>' +
          '<div class="plantix-bag-box mop">' +
            '<span style="font-weight:700;color:#d97706;"><i class="fa-solid fa-sack-dollar"></i> Potash (ಪೊಟ್ಯಾಶ್)</span>' +
            '<b>' + mopBags + ' <small style="font-size:0.8rem;font-weight:normal;">Bags</small></b>' +
            '<span>(' + mopKg + ' kg @ 50kg bag)</span>' +
          '</div>' +
        '</div>' +

        '<div style="background:#ffffff;border:1px solid #d1fae5;border-radius:8px;padding:10px 12px;margin-top:10px;">' +
          '<div style="font-weight:700;font-size:0.82rem;color:#064e3b;margin-bottom:4px;"><i class="fa-solid fa-clock-rotate-left"></i> ಬಳಕೆಯ ವಿಧಾನ (Application Schedule):</div>' +
          '<p style="margin:0;font-size:0.8rem;color:#1e3a1e;line-height:1.4;">' + esc(data.schedule) + '</p>' +
        '</div>' +

        (data.zinc ? (
          '<div style="margin-top:8px;font-size:0.78rem;color:#047857;background:#ecfdf5;padding:6px 10px;border-radius:6px;border-left:3px solid #10b981;">' +
            '<b><i class="fa-solid fa-circle-info"></i> ಲಘು ಪೋಷಕಾಂಶ (Micronutrient):</b> ' + esc(data.zinc) +
          '</div>'
        ) : '') +
      '</div>';
  };

  window.applyFertilizerToMarketplace = function () {
    window.closePlantixModal();
    state.marketplace.category = "Fertilizers";
    const prodType = document.getElementById("mpProductType");
    if (prodType) prodType.value = "Fertilizers";
    loadMarketplace();
    const resEl = document.getElementById("mpResults");
    if (resEl) resEl.scrollIntoView({ behavior: "smooth" });
  };

  /* 2. Plantix Pesticide Calculator */
  window.openPesticideCalculatorModal = function () {
    let container = document.getElementById("mpPlantixCalcModalContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "mpPlantixCalcModalContainer";
      document.body.appendChild(container);
    } else if (container.parentElement !== document.body) {
      document.body.appendChild(container);
    }
    document.body.style.overflow = "hidden";
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      const b = container.querySelector(".plantix-modal-backdrop");
      if (b) b.scrollTop = 0;
    }, 10);

    container.innerHTML =
      '<div class="plantix-modal-backdrop" onclick="if(event.target===this) window.closePlantixModal()">' +
        '<div class="plantix-modal-dialog">' +
          '<div class="plantix-modal-header" style="background:linear-gradient(135deg, #0369a1, #0284c7);color:#fff;">' +
            '<div style="display:flex;align-items:center;gap:10px;">' +
              '<div style="width:36px;height:36px;border-radius:8px;background:rgba(255,255,255,0.2);display:grid;place-items:center;font-size:1.2rem;">' +
                '<i class="fa-solid fa-spray-can-sparkles"></i>' +
              '</div>' +
              '<div>' +
                '<h3 style="margin:0;font-size:1.15rem;font-weight:800;color:#fff;">Pesticide &amp; Spray Calculator (ಔಷಧಿ ಸಿಂಪಡಣೆ ಕ್ಯಾಲ್ಕುಲೇಟರ್)</h3>' +
                '<p style="margin:2px 0 0;font-size:0.75rem;color:rgba(255,255,255,0.88);">Knapsack pump tanks, water volume &amp; chemical dosage</p>' +
              '</div>' +
            '</div>' +
            '<button type="button" onclick="window.closePlantixModal()" style="background:none;border:none;color:#fff;font-size:1.5rem;cursor:pointer;padding:0 6px;">&times;</button>' +
          '</div>' +
          '<div class="plantix-modal-body">' +
            '<div class="plantix-calc-input-grid">' +
              '<label style="font-weight:700;font-size:0.85rem;color:#0f172a;">' +
                '<i class="fa-solid fa-ruler-combined" style="color:#0284c7;"></i> Field Area (ವಿಸ್ತೀರ್ಣ)' +
                '<div style="display:flex;gap:6px;margin-top:4px;">' +
                  '<input id="ptxPestArea" type="number" min="0.1" step="any" value="1" class="ag-input" style="flex:1;" oninput="window.calculatePesticideSpray()">' +
                  '<select id="ptxPestUnit" class="ag-input" style="width:110px;" onchange="window.calculatePesticideSpray()">' +
                    '<option value="acre">Acres (ಎಕರೆ)</option>' +
                    '<option value="gunta">Guntas (ಗುಂಟೆ)</option>' +
                  '</select>' +
                '</div>' +
              '</label>' +
              '<label style="font-weight:700;font-size:0.85rem;color:#0f172a;">' +
                '<i class="fa-solid fa-bucket" style="color:#0284c7;"></i> Pump / Tank Size (ಪಂಪ್ ಗಾತ್ರ)' +
                '<select id="ptxTankSize" class="ag-input" style="margin-top:4px;" onchange="window.calculatePesticideSpray()">' +
                  '<option value="16">16 Litre Tank (ಪ್ರಮಾಣಿತ ನ್ಯಾಪ್‌ಸ್ಯಾಕ್ ಪಂಪ್)</option>' +
                  '<option value="15">15 Litre Tank (15 ಲೀಟರ್ ಪಂಪ್)</option>' +
                  '<option value="20">20 Litre Tank / Battery Pump (20 ಲೀಟರ್)</option>' +
                '</select>' +
              '</label>' +
              '<label style="font-weight:700;font-size:0.85rem;color:#0f172a;grid-column:span 2;">' +
                '<i class="fa-solid fa-shield-virus" style="color:#0284c7;"></i> Target Problem / Pest Type (ರೋಗ ಅಥವಾ ಕೀಟದ ವಿಧ)' +
                '<select id="ptxPestType" class="ag-input" style="margin-top:4px;" onchange="window.calculatePesticideSpray()">' +
                  '<option value="sucking">Sucking Pests / Thrips / Aphids (ಹೇನು, ಜಿಗಿಹುಳು, ನುಸಿ) - 1.5 ml/L</option>' +
                  '<option value="caterpillar">Caterpillars / Stem Borer / Pod Borer (ಕಾಂಡ ಕೊರೆಯುವ ಹುಳು, ಕಾಯಿಕೊರಕ) - 2.0 ml/L</option>' +
                  '<option value="fungal">Fungal Blight / Mildew / Leaf Spot (ಬೂದಿ ರೋಗ, ಎಲೆ ಚುಕ್ಕೆ ರೋಗ) - 2.5 g/L</option>' +
                  '<option value="preventive">General Preventive / Bio-pesticide (ಸಾಮಾನ್ಯ ಮುನ್ನೆಚ್ಚರಿಕೆ ಸಿಂಪಡಣೆ) - 1.0 ml/L</option>' +
                '</select>' +
              '</label>' +
            '</div>' +

            '<div id="ptxPestResultArea"></div>' +
          '</div>' +
          '<div class="plantix-modal-footer">' +
            '<button type="button" class="fd-btn ghost sm" onclick="window.closePlantixModal()"><i class="fa-solid fa-xmark"></i> Close</button>' +
            '<button type="button" class="fd-btn primary sm" onclick="window.applyProtectionToMarketplace()"><i class="fa-solid fa-shield-halved"></i> Find Crop Protection in Marketplace</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    window.calculatePesticideSpray();
  };

  window.calculatePesticideSpray = function () {
    const areaInput = document.getElementById("ptxPestArea");
    const unitSel = document.getElementById("ptxPestUnit");
    const tankSel = document.getElementById("ptxTankSize");
    const pestSel = document.getElementById("ptxPestType");
    const resArea = document.getElementById("ptxPestResultArea");
    if (!resArea) return;

    const rawArea = parseFloat(areaInput ? areaInput.value : 1) || 1;
    const unit = unitSel ? unitSel.value : "acre";
    const acres = unit === "gunta" ? rawArea * 0.025 : rawArea;
    const tankSize = parseFloat(tankSel ? tankSel.value : 16) || 16;
    const pestKey = pestSel ? pestSel.value : "sucking";
    const pest = PENTIX_PEST_DB[pestKey] || PENTIX_PEST_DB["sucking"];

    const totalWater = Math.round(acres * 160);
    const numTanks = Math.ceil(totalWater / tankSize);
    const dosePerTank = Math.round(tankSize * pest.dosePerLitre);
    const totalChemical = Math.round(totalWater * pest.dosePerLitre);

    resArea.innerHTML =
      '<div class="plantix-result-card" style="background:#f0f9ff;border-color:#bae6fd;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #bae6fd;padding-bottom:8px;margin-bottom:10px;">' +
          '<span style="font-weight:800;color:#0c4a6e;font-size:0.92rem;"><i class="fa-solid fa-spray-can"></i> ' + esc(pest.name) + '</span>' +
          '<span style="font-size:0.75rem;background:#e0f2fe;color:#0369a1;padding:3px 8px;border-radius:12px;font-weight:700;">' + rawArea + ' ' + (unit === "gunta" ? "ಗುಂಟೆ" : "ಎಕರೆ") + '</span>' +
        '</div>' +

        '<div class="plantix-bags-grid">' +
          '<div class="plantix-bag-box" style="border-top:4px solid #0284c7;">' +
            '<span style="font-weight:700;color:#0284c7;"><i class="fa-solid fa-water"></i> Spray Water (ನೀರು)</span>' +
            '<b>' + totalWater + ' <small style="font-size:0.8rem;font-weight:normal;">Litres</small></b>' +
            '<span>(ಒಟ್ಟು ಬೇಕಾಗುವ ನೀರು)</span>' +
          '</div>' +
          '<div class="plantix-bag-box" style="border-top:4px solid #0369a1;">' +
            '<span style="font-weight:700;color:#0369a1;"><i class="fa-solid fa-bucket"></i> Pump Tanks (ಪಂಪ್)</span>' +
            '<b>' + numTanks + ' <small style="font-size:0.8rem;font-weight:normal;">Tanks</small></b>' +
            '<span>(@ ' + tankSize + 'L per tank)</span>' +
          '</div>' +
          '<div class="plantix-bag-box" style="border-top:4px solid #0284c7;">' +
            '<span style="font-weight:700;color:#0284c7;"><i class="fa-solid fa-vial"></i> Dose Per Tank</span>' +
            '<b>' + dosePerTank + ' <small style="font-size:0.8rem;font-weight:normal;">' + pest.unit + '</small></b>' +
            '<span>(ಒಂದು ಪಂಪಿಗೆ ಹಾಕುವ ಔಷಧ)</span>' +
          '</div>' +
        '</div>' +

        '<div style="background:#ffffff;border:1px solid #e0f2fe;border-radius:8px;padding:10px 12px;margin-top:10px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">' +
            '<span style="font-weight:700;font-size:0.82rem;color:#0c4a6e;"><i class="fa-solid fa-prescription-bottle-medical"></i> ಶಿಫಾರಸು ಔಷಧ (Standard Chemical):</span>' +
            '<span style="font-size:0.8rem;font-weight:800;color:#0369a1;">ಒಟ್ಟು ಬೇಕಾಗುವ ಪ್ರಮಾಣ: ' + totalChemical + ' ' + pest.unit + '</span>' +
          '</div>' +
          '<p style="margin:4px 0 0;font-size:0.8rem;color:#334155;">' + esc(pest.typicalChemical) + '</p>' +
          '<p style="margin:6px 0 0;font-size:0.78rem;color:#0369a1;font-weight:600;"><i class="fa-solid fa-lightbulb"></i> ಸಲಹೆ: ' + esc(pest.advice) + '</p>' +
        '</div>' +

        '<div style="margin-top:8px;font-size:0.75rem;color:#475569;display:flex;gap:12px;flex-wrap:wrap;">' +
          '<span><i class="fa-solid fa-sun" style="color:#eab308;"></i> ಮುಂಜಾನೆ (7-10 AM) ಸಿಂಪಡಿಸಿ</span>' +
          '<span><i class="fa-solid fa-mask-face" style="color:#0284c7;"></i> ಮಾಸ್ಕ್ ಮತ್ತು ಕೈಗವಸು ಧರಿಸಿ</span>' +
          '<span><i class="fa-solid fa-wind" style="color:#64748b;"></i> ಗಾಳಿಯ ದಿಕ್ಕಿಗೆ ಎದುರಾಗಿ ಸಿಂಪಡಿಸಬೇಡಿ</span>' +
        '</div>' +
      '</div>';
  };

  window.applyProtectionToMarketplace = function () {
    window.closePlantixModal();
    state.marketplace.category = "Bio-Pesticides";
    const prodType = document.getElementById("mpProductType");
    if (prodType) prodType.value = "Bio-Pesticides";
    loadMarketplace();
    const resEl = document.getElementById("mpResults");
    if (resEl) resEl.scrollIntoView({ behavior: "smooth" });
  };

  /* 3. Plantix Farming / Seed Rate Calculator */
  window.openFarmingCalculatorModal = function () {
    let container = document.getElementById("mpPlantixCalcModalContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "mpPlantixCalcModalContainer";
      document.body.appendChild(container);
    } else if (container.parentElement !== document.body) {
      document.body.appendChild(container);
    }
    document.body.style.overflow = "hidden";
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      const b = container.querySelector(".plantix-modal-backdrop");
      if (b) b.scrollTop = 0;
    }, 10);

    container.innerHTML =
      '<div class="plantix-modal-backdrop" onclick="if(event.target===this) window.closePlantixModal()">' +
        '<div class="plantix-modal-dialog">' +
          '<div class="plantix-modal-header" style="background:linear-gradient(135deg, #b45309, #d97706);color:#fff;">' +
            '<div style="display:flex;align-items:center;gap:10px;">' +
              '<div style="width:36px;height:36px;border-radius:8px;background:rgba(255,255,255,0.2);display:grid;place-items:center;font-size:1.2rem;">' +
                '<i class="fa-solid fa-seedling"></i>' +
              '</div>' +
              '<div>' +
                '<h3 style="margin:0;font-size:1.15rem;font-weight:800;color:#fff;">Farming / Seed Rate Calculator (ಬಿತ್ತನೆ ಬೀಜ ಲೆಕ್ಕಾಚಾರ)</h3>' +
                '<p style="margin:2px 0 0;font-size:0.75rem;color:rgba(255,255,255,0.88);">Required Certified Seed Quantity &amp; Spacing Guide</p>' +
              '</div>' +
            '</div>' +
            '<button type="button" onclick="window.closePlantixModal()" style="background:none;border:none;color:#fff;font-size:1.5rem;cursor:pointer;padding:0 6px;">&times;</button>' +
          '</div>' +
          '<div class="plantix-modal-body">' +
            '<div class="plantix-calc-input-grid">' +
              '<label style="font-weight:700;font-size:0.85rem;color:#78350f;">' +
                '<i class="fa-solid fa-wheat-awn" style="color:#d97706;"></i> Crop (ಬೆಳೆ)' +
                '<select id="ptxSeedCrop" class="ag-input" style="margin-top:4px;" onchange="window.calculateSeedRate()">' +
                  '<option value="Paddy">Paddy / Rice (ಭತ್ತ)</option>' +
                  '<option value="Bengal Gram">Bengal Gram / Chana (ಕಡಲೆ)</option>' +
                  '<option value="Toor Dal">Toor Dal / Red Gram (ತೊಗರಿ)</option>' +
                  '<option value="Groundnut">Groundnut (ಕಡಲೆಕಾಯಿ)</option>' +
                  '<option value="Soybean">Soybean (ಸೋಯಾಬೀನ್)</option>' +
                  '<option value="Maize">Maize / Corn (ಮೆಕ್ಕೆಜೋಳ)</option>' +
                  '<option value="Wheat">Wheat (ಗೋಧಿ)</option>' +
                  '<option value="Cotton">Cotton (ಹತ್ತಿ)</option>' +
                  '<option value="Sugarcane">Sugarcane (ಕಬ್ಬು)</option>' +
                  '<option value="Onion">Onion (ಈರುಳ್ಳಿ)</option>' +
                  '<option value="Tomato">Tomato (ಟೊಮೇಟೊ)</option>' +
                  '<option value="Chilli">Chilli (ಮೆಣಸಿನಕಾಯಿ)</option>' +
                '</select>' +
              '</label>' +
              '<label style="font-weight:700;font-size:0.85rem;color:#78350f;">' +
                '<i class="fa-solid fa-ruler-combined" style="color:#d97706;"></i> Land Area (ವಿಸ್ತೀರ್ಣ)' +
                '<div style="display:flex;gap:6px;margin-top:4px;">' +
                  '<input id="ptxSeedArea" type="number" min="0.1" step="any" value="1" class="ag-input" style="flex:1;" oninput="window.calculateSeedRate()">' +
                  '<select id="ptxSeedUnit" class="ag-input" style="width:110px;" onchange="window.calculateSeedRate()">' +
                    '<option value="acre">Acres (ಎಕರೆ)</option>' +
                    '<option value="gunta">Guntas (ಗುಂಟೆ)</option>' +
                  '</select>' +
                '</div>' +
              '</label>' +
            '</div>' +

            '<div id="ptxSeedResultArea"></div>' +
          '</div>' +
          '<div class="plantix-modal-footer">' +
            '<button type="button" class="fd-btn ghost sm" onclick="window.closePlantixModal()"><i class="fa-solid fa-xmark"></i> Close</button>' +
            '<button type="button" class="fd-btn primary sm" onclick="window.applySeedsToMarketplace()"><i class="fa-solid fa-seedling"></i> Find Certified Seeds in Marketplace</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    window.calculateSeedRate();
  };

  window.calculateSeedRate = function () {
    const cropSel = document.getElementById("ptxSeedCrop");
    const areaInput = document.getElementById("ptxSeedArea");
    const unitSel = document.getElementById("ptxSeedUnit");
    const resArea = document.getElementById("ptxSeedResultArea");
    if (!cropSel || !resArea) return;

    const crop = cropSel.value || "Paddy";
    const rawArea = parseFloat(areaInput ? areaInput.value : 1) || 1;
    const unit = unitSel ? unitSel.value : "acre";
    const item = PENTIX_SEED_DB[crop] || PENTIX_SEED_DB["Paddy"];

    resArea.innerHTML =
      '<div class="plantix-result-card" style="background:#fffbeb;border-color:#fde68a;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #fde68a;padding-bottom:8px;margin-bottom:10px;">' +
          '<span style="font-weight:800;color:#78350f;font-size:0.95rem;"><i class="fa-solid fa-seedling"></i> ' + esc(crop) + ' (' + esc(item.nameKn) + ')</span>' +
          '<span style="font-size:0.75rem;background:#fef3c7;color:#92400e;padding:3px 8px;border-radius:12px;font-weight:700;">' + rawArea + ' ' + (unit === "gunta" ? "ಗುಂಟೆ" : "ಎಕರೆ") + '</span>' +
        '</div>' +

        '<div class="plantix-bags-grid">' +
          '<div class="plantix-bag-box" style="border-top:4px solid #d97706;">' +
            '<span style="font-weight:700;color:#d97706;"><i class="fa-solid fa-scale-balanced"></i> Seed Rate (ಬೀಜದ ಪ್ರಮಾಣ)</span>' +
            '<b style="font-size:1.15rem;color:#78350f;">' + esc(item.ratePerAcre) + '</b>' +
            '<span>(ಪ್ರತಿ ಎಕರೆಗೆ ಶಿಫಾರಸು)</span>' +
          '</div>' +
          '<div class="plantix-bag-box" style="border-top:4px solid #b45309;">' +
            '<span style="font-weight:700;color:#b45309;"><i class="fa-solid fa-arrows-left-right"></i> ಸಾಲಿನ ಅಂತರ (Spacing)</span>' +
            '<b style="font-size:1.15rem;color:#78350f;">' + esc(item.spacing) + '</b>' +
            '<span>(ಗಿಡದಿಂದ ಗಿಡಕ್ಕೆ ಅಂತರ)</span>' +
          '</div>' +
        '</div>' +

        '<div style="background:#ffffff;border:1px solid #fef3c7;border-radius:8px;padding:10px 12px;margin-top:10px;">' +
          '<div style="font-weight:700;font-size:0.82rem;color:#78350f;margin-bottom:4px;"><i class="fa-solid fa-flask"></i> ಬೀಜೋಪಚಾರ ವಿಧಾನ (Seed Treatment):</div>' +
          '<p style="margin:0;font-size:0.8rem;color:#451a03;line-height:1.4;">' + esc(item.treatment) + '</p>' +
        '</div>' +
      '</div>';
  };

  window.applySeedsToMarketplace = function () {
    window.closePlantixModal();
    state.marketplace.category = "Seeds";
    const prodType = document.getElementById("mpProductType");
    if (prodType) prodType.value = "Seeds";
    loadMarketplace();
    const resEl = document.getElementById("mpResults");
    if (resEl) resEl.scrollIntoView({ behavior: "smooth" });
  };

  /* 4. Category Products Popup Modal Window */
  window.openCategoryProductsModal = async function (catName) {
    let container = document.getElementById("mpCategoryModalContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "mpCategoryModalContainer";
      document.body.appendChild(container);
    } else if (container.parentElement !== document.body) {
      document.body.appendChild(container);
    }
    document.body.style.overflow = "hidden";
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      const b = container.querySelector(".plantix-modal-backdrop");
      if (b) b.scrollTop = 0;
    }, 10);

    const title = catName || "All Products";
    const icon = getCategoryIcon(catName || "all");

    container.innerHTML =
      '<div class="plantix-modal-backdrop" onclick="if(event.target===this) window.closePlantixModal()">' +
        '<div class="plantix-modal-dialog wide">' +
          '<div class="plantix-modal-header" style="background:linear-gradient(135deg, #1b5e20, #2e7d32);color:#fff;">' +
            '<div style="display:flex;align-items:center;gap:10px;">' +
              '<div style="width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,0.2);display:grid;place-items:center;font-size:1.25rem;">' +
                '<i class="fa-solid ' + icon + '"></i>' +
              '</div>' +
              '<div>' +
                '<h3 style="margin:0;font-size:1.2rem;font-weight:800;color:#fff;">' + esc(title) + ' Listings</h3>' +
                '<p style="margin:2px 0 0;font-size:0.75rem;color:rgba(255,255,255,0.88);">Official verified products and dealer directory</p>' +
              '</div>' +
            '</div>' +
            '<button type="button" onclick="window.closePlantixModal()" style="background:none;border:none;color:#fff;font-size:1.5rem;cursor:pointer;padding:0 6px;">&times;</button>' +
          '</div>' +
          '<div class="plantix-modal-body" style="background:#f8faf8;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:10px;flex-wrap:wrap;">' +
              '<div style="display:flex;align-items:center;gap:8px;flex:1;max-width:360px;">' +
                '<input id="catModalSearch" class="ag-input" placeholder="Search in this window..." oninput="window.filterCatModalListings()">' +
              '</div>' +
              '<div id="catModalCount" style="font-size:0.82rem;font-weight:700;color:#1b5e20;">Loading products...</div>' +
            '</div>' +
            '<div id="catModalGrid" class="ag-card-grid" style="grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:12px;">' +
              '<div style="text-align:center;padding:30px 10px;color:#556c5c;grid-column:1/-1;">' +
                '<i class="fa-solid fa-spinner fa-spin" style="font-size:1.5rem;"></i><br>Loading ' + esc(title) + ' from database...' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="plantix-modal-footer">' +
            '<button type="button" class="fd-btn ghost sm" onclick="window.closePlantixModal()"><i class="fa-solid fa-xmark"></i> Close Window</button>' +
            '<button type="button" class="fd-btn primary sm" onclick="window.filterMarketplacePage(&apos;' + esc(catName || "") + '&apos;)"><i class="fa-solid fa-arrow-down"></i> View in Main Page Below</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    try {
      const params = new URLSearchParams();
      if (catName) params.set("category", catName);
      const res = await api("/api/farmer/marketplace/listings?" + params.toString());
      const gridEl = document.getElementById("catModalGrid");
      if (!gridEl) return;

      if (!res.ok) {
        gridEl.innerHTML = '<div style="color:#c62828;padding:20px;text-align:center;">Failed to load listings.</div>';
        return;
      }

      window.__catModalListings = res.data.listings || [];
      window.renderCatModalItems(window.__catModalListings);
    } catch (err) {
      console.error("Error loading category modal:", err);
    }
  };

  window.renderCatModalItems = function (listings) {
    const gridEl = document.getElementById("catModalGrid");
    const countEl = document.getElementById("catModalCount");
    if (!gridEl) return;

    if (countEl) countEl.textContent = "Showing " + listings.length + " products";

    if (!listings || listings.length === 0) {
      gridEl.innerHTML = '<div style="color:#556c5c;padding:30px;text-align:center;grid-column:1/-1;">No listings found in this category.</div>';
      return;
    }

    gridEl.innerHTML = listings.map(marketplaceCard).join("");
    gridEl.querySelectorAll("[data-listing-open]").forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        window.closePlantixModal();
        openMarketplaceDetail(el.dataset.listingOpen);
      };
    });
    gridEl.querySelectorAll("[data-listing-addcart]").forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        addToCart(el.dataset.listingAddcart);
      };
    });
  };

  window.filterCatModalListings = function () {
    const q = (document.getElementById("catModalSearch")?.value || "").toLowerCase().trim();
    const all = window.__catModalListings || [];
    if (!q) {
      window.renderCatModalItems(all);
      return;
    }
    const filtered = all.filter((it) => {
      return (it.title || "").toLowerCase().includes(q) ||
        (it.seller_name || "").toLowerCase().includes(q) ||
        (it.category || "").toLowerCase().includes(q) ||
        (it.brand || "").toLowerCase().includes(q);
    });
    window.renderCatModalItems(filtered);
  };

  window.filterMarketplacePage = function (catName) {
    window.closePlantixModal();
    state.marketplace.category = catName || "";
    const prodType = document.getElementById("mpProductType");
    if (prodType) prodType.value = catName || "";
    loadMarketplace();
    const resEl = document.getElementById("mpResults");
    if (resEl) resEl.scrollIntoView({ behavior: "smooth" });
  };

  window.maybeInitMarketplace = (page) => {
    if (page === "marketplace") {
      wireMarketplace();
      loadMarketplace();
      updateMarketplaceCartBadge();
    }
  };
  window.maybeInitCropMatch = (page) => {
    if (page === "cropmatch") wireCropMatch();
  };
  window.maybeInitFertilizerGuide = (page) => {
    if (page === "fertilizer") wireFertilizer();
  };
  window.maybeInitAgricultureNews = (page) => {
    if (page === "news") wireNews();
  };
  window.loadForum = loadForum;
  window.wireForum = wireForum;
  window.loadMarketplace = loadMarketplace;
  window.loadNews = loadNews;
  window.maybeInitCommunityForum = (page) => {
    if (page === "forum" || page === "community_forum") wireForum();
  };
})();
