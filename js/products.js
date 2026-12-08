(function () {
  const I18N = {
    en: {
      navHome: "Home",
      navProducts: "Products",
      navTools: "AI Tools",
      navFaq: "FAQ",
      navSupport: "Support",
      navPortal: "Farmer Portal",
      heroTitle: "Products",
      heroSub: "Verified seeds, fertilizers, farm tools, and irrigation equipment for modern farming.",
      catAll: "All",
      catFert: "Fertilizers",
      catSeeds: "Seeds",
      catOrg: "Organic & Bio",
      catTools: "Tools & Machinery",
      catIrrig: "Irrigation",
      catProduce: "Crop Produce",
      loading: "Loading products…",
      quickAdd: "+ Quick Add",
      added: "✓ Added",
      toolsEyebrow: "Smart Agri Platform",
      toolsTitle: "Digital Farming Tools",
      toolsSub: "Free decision-support tools included in the Farmer Portal.",
      toolDisease: "AI Disease Detector",
      toolDiseaseD: "Scan leaf photos for instant crop disease guidance.",
      toolCrop: "Crop Advisor",
      toolCropD: "Find the best crops for your soil and season.",
      toolMandi: "APMC Mandi Rates",
      toolMandiD: "Check daily commodity prices across Karnataka markets.",
      faqTitle: "Frequently Asked Questions",
      faqSub: "Quick answers about our verified agricultural products, pricing, and smart farming tools.",
      faqBadge: "Verified Government & Cooperative Rates",
      supEyebrow: "Get in touch",
      supTitle: "Service And Support",
      supText: "Product orders, advisory support, and verified agricultural guidance are available through the Smart Agri Portal and authorized Raitha Samparka Kendra partners.",
      footerTitle: "Grow Smarter, Not Harder.",
      footerSub: "Discover innovative tools and verified inputs that simplify farming while maximizing yields.",
      cartLabel: "Cart",
      cartTitle: "Your Selected Products",
      cartTotal: "Estimated Total",
      cartCheckout: "Continue in Farmer Portal",
      emptyCart: "No products added yet. Use + Quick Add on any product card.",
      langSwitch: "ಕನ್ನಡ",
      faqs: [
        {
          q: "Are the fertilizer and seed prices verified?",
          a: "Yes. Fertilizer prices follow statutory MRP / NBS ceilings notified by the Department of Fertilizers (GoI), and seed/input listings come from authorized cooperatives, KSSC, and Raitha Samparka Kendra benchmarks."
        },
        {
          q: "How do I place an order for agricultural products?",
          a: "Click + Quick Add to shortlist items in your cart, then click Continue in Farmer Portal to log in, confirm delivery details, and complete checkout (online payment or Cash on Delivery where supported)."
        },
        {
          q: "How does the AI Crop Disease Detector work?",
          a: "Inside the Farmer Portal, upload or capture a clear photo of an affected leaf, stem, or fruit. The platform analyzes the image to identify likely diseases and suggests ICAR-aligned management practices."
        },
        {
          q: "What other tools are included in Smart Agri?",
          a: "Registered farmers get free access to the Crop Advisor, Fertilizer Guide, Personal Advisory, 7-day Weather Forecast, live APMC / Mandi Rates, Government Schemes, Agriculture News, and the Community Forum."
        },
        {
          q: "How can I contact support or an Agriculture Officer?",
          a: "Use the WhatsApp support button below for quick assistance, or sign in to the Farmer Portal to post questions in the Community & Advisory Forum."
        }
      ]
    },
    kn: {
      navHome: "ಮುಖಪುಟ",
      navProducts: "ಉತ್ಪನ್ನಗಳು",
      navTools: "ಡಿಜಿಟಲ್ ಸೇವೆಗಳು",
      navFaq: "ಪ್ರಶ್ನೆಗಳು",
      navSupport: "ಸಹಾಯ",
      navPortal: "ರೈತರ ಪೋರ್ಟಲ್",
      heroTitle: "ಉತ್ಪನ್ನಗಳು",
      heroSub: "ಆಧುನಿಕ ಕೃಷಿಗಾಗಿ ದೃಢೀಕೃತ ಬೀಜಗಳು, ರಸಗೊಬ್ಬರಗಳು, ಕೃಷಿ ಉಪಕರಣಗಳು ಮತ್ತು ನೀರಾವರಿ ಸಾಮಗ್ರಿಗಳು.",
      catAll: "ಎಲ್ಲವೂ",
      catFert: "ರಸಗೊಬ್ಬರಗಳು",
      catSeeds: "ಬೀಜಗಳು",
      catOrg: "ಸಾವಯವ ಮತ್ತು ಜೈವಿಕ",
      catTools: "ಉಪಕರಣ ಮತ್ತು ಯಂತ್ರಗಳು",
      catIrrig: "ನೀರಾವರಿ",
      catProduce: "ಕೃಷಿ ಉತ್ಪನ್ನಗಳು",
      loading: "ಉತ್ಪನ್ನಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
      quickAdd: "+ ಸೇರಿಸಿ",
      added: "✓ ಸೇರಿಸಲಾಗಿದೆ",
      toolsEyebrow: "ಸ್ಮಾರ್ಟ್ ಅಗ್ರಿ ವೇದಿಕೆ",
      toolsTitle: "ಡಿಜಿಟಲ್ ಕೃಷಿ ಸೇವೆಗಳು",
      toolsSub: "ರೈತರ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಲಭ್ಯವಿರುವ ಉಚಿತ ಸಲಹಾ ಸೇವೆಗಳು.",
      toolDisease: "ಎಲೆ ರೋಗ ಪತ್ತೆ",
      toolDiseaseD: "ಫೋಟೋ ಮೂಲಕ ಬೆಳೆ ರೋಗವನ್ನು ತಕ್ಷಣ ಗುರುತಿಸಿ.",
      toolCrop: "ಬೆಳೆ ಸಲಹೆಗಾರ",
      toolCropD: "ನಿಮ್ಮ ಮಣ್ಣು ಮತ್ತು ಋತುವಿಗೆ ಸೂಕ್ತ ಬೆಳೆ ಆಯ್ಕೆ ಮಾಡಿ.",
      toolMandi: "ಎಪಿಎಂಸಿ ಮಂಡಿ ದರ",
      toolMandiD: "ಕರ್ನಾಟಕ ಮಾರುಕಟ್ಟೆಗಳ ದೈನಂದಿನ ದರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
      faqTitle: "ಪದೇ ಪದೇ ಕೇಳಲಾಗುವ ಪ್ರಶ್ನೆಗಳು",
      faqSub: "ದೃಢೀಕೃತ ಕೃಷಿ ಉತ್ಪನ್ನಗಳು, ದರಗಳು ಮತ್ತು ಸ್ಮಾರ್ಟ್ ಕೃಷಿ ಸೇವೆಗಳ ಕುರಿತು ಮಾಹಿತಿ.",
      faqBadge: "ದೃಢೀಕೃತ ಸರ್ಕಾರಿ ಮತ್ತು ಸಹಕಾರಿ ದರಗಳು",
      supEyebrow: "ಸಂಪರ್ಕಿಸಿ",
      supTitle: "ಸೇವೆ ಮತ್ತು ಬೆಂಬಲ",
      supText: "ಉತ್ಪನ್ನ ಆದೇಶಗಳು ಮತ್ತು ಕೃಷಿ ಸಲಹೆಗಳು ಸ್ಮಾರ್ಟ್ ಅಗ್ರಿ ಪೋರ್ಟಲ್ ಮತ್ತು ಅಧಿಕೃತ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರಗಳ ಮೂಲಕ ಲಭ್ಯವಿದೆ.",
      footerTitle: "ಬುದ್ಧಿವಂತಿಕೆಯಿಂದ ಕೃಷಿ ಮಾಡಿ.",
      footerSub: "ಇಳುವರಿ ಹೆಚ್ಚಿಸಲು ಸರಳವಾದ ಆಧುನಿಕ ಕೃಷಿ ಸಲಕರಣೆಗಳು ಮತ್ತು ದೃಢೀಕೃತ ಒಳಹರಿವುಗಳು.",
      cartLabel: "ಕಾರ್ಟ್",
      cartTitle: "ಆಯ್ಕೆ ಮಾಡಿದ ಉತ್ಪನ್ನಗಳು",
      cartTotal: "ಅಂದಾಜು ಮೊತ್ತ",
      cartCheckout: "ರೈತರ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಮುಂದುವರಿಸಿ",
      emptyCart: "ಇನ್ನೂ ಯಾವುದೇ ಉತ್ಪನ್ನಗಳನ್ನು ಸೇರಿಸಿಲ್ಲ.",
      langSwitch: "EN",
      faqs: [
        {
          q: "ರಸಗೊಬ್ಬರ ಮತ್ತು ಬೀಜಗಳ ದರಗಳು ದೃಢೀಕೃತವಾಗಿವೆಯೇ?",
          a: "ಹೌದು. ರಸಗೊಬ್ಬರ ದರಗಳು ಭಾರತ ಸರ್ಕಾರದ ಎಂಆರ್‌ಪಿ / ಎನ್‌ಬಿಎಸ್ ಮಿತಿಗಳನ್ನು ಅನುಸರಿಸುತ್ತವೆ ಮತ್ತು ಬೀಜಗಳು ಅಧಿಕೃತ ಸಹಕಾರಿ ಹಾಗೂ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರಗಳಿಂದ ಪಟ್ಟಿ ಮಾಡಲ್ಪಟ್ಟಿವೆ."
        },
        {
          q: "ಉತ್ಪನ್ನಗಳನ್ನು ಆರ್ಡರ್ ಮಾಡುವುದು ಹೇಗೆ?",
          a: "+ ಸೇರಿಸಿ ಬಟನ್ ಒತ್ತಿ ಉತ್ಪನ್ನಗಳನ್ನು ಕಾರ್ಟ್‌ಗೆ ಸೇರಿಸಿ, ನಂತರ ರೈತರ ಪೋರ್ಟಲ್‌ಗೆ ಲಾಗಿನ್ ಆಗಿ ಆರ್ಡರ್ ಪೂರ್ಣಗೊಳಿಸಿ."
        },
        {
          q: "ಎಲೆ ರೋಗ ಪತ್ತೆ ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ?",
          a: "ರೈತರ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಬಾಧಿತ ಎಲೆ, ಕಾಂಡ ಅಥವಾ ಹಣ್ಣಿನ ಸ್ಪಷ್ಟ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ತಕ್ಷಣದ ರೋಗ ಮಾಹಿತಿ ಮತ್ತು ಚಿಕಿತ್ಸಾ ಸಲಹೆ ಪಡೆಯಿರಿ."
        },
        {
          q: "ಸ್ಮಾರ್ಟ್ ಅಗ್ರಿಯಲ್ಲಿ ಇತರ ಯಾವ ಸೇವೆಗಳಿವೆ?",
          a: "ಬೆಳೆ ಸಲಹೆಗಾರ, ರಸಗೊಬ್ಬರ ಮಾರ್ಗದರ್ಶಿ, ವೈಯಕ್ತಿಕ ಸಲಹೆ, ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ, ಮಂಡಿ ದರಗಳು, ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು, ಕೃಷಿ ಸುದ್ದಿಗಳು ಮತ್ತು ರೈತರ ವೇದಿಕೆ ಲಭ್ಯವಿದೆ."
        },
        {
          q: "ಸಹಾಯಕ್ಕಾಗಿ ಸಂಪರ್ಕಿಸುವುದು ಹೇಗೆ?",
          a: "ಕೆಳಗಿನ ವಾಟ್ಸಾಪ್ ಬಟನ್ ಬಳಸಿ ಸಂಪರ್ಕಿಸಿ ಅಥವಾ ರೈತರ ಪೋರ್ಟಲ್‌ನ ವೇದಿಕೆಯಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳಿ."
        }
      ]
    }
  };

  let lang = localStorage.getItem("sa_products_lang") || "en";
  let products = [];
  let activeCategory = "ALL";
  let cart = loadCart();
  let activeModalProductId = null;

  function loadCart() {
    try {
      const saved = JSON.parse(localStorage.getItem("sa_products_cart") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (e) {
      return [];
    }
  }

  function saveCart() {
    localStorage.setItem("sa_products_cart", JSON.stringify(cart));
  }

  function formatINR(value) {
    const num = Number(value || 0);
    return "Rs. " + num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " INR";
  }

  function t(key) {
    return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  }

  function esc(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  function matchesCategory(item, cat) {
    if (cat === "ALL") return true;
    const c = (item.category || "").toLowerCase();
    if (cat === "Organic") return c.includes("organic") || c.includes("bio") || c.includes("soil");
    if (cat === "Tools") return c.includes("tool") || c.includes("machin");
    if (cat === "Irrigation") return c.includes("irrig");
    return (item.category || "") === cat;
  }

  function isInCart(id) {
    return cart.some(c => c.id === id);
  }

  function addToCart(product) {
    const existing = cart.find(c => c.id === product.id);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({
        id: product.id,
        title: product.title,
        price: product.price,
        image: product.image,
        qty: 1
      });
    }
    saveCart();
    renderProducts();
    updateCartUI();
    updateModalButton();
  }

  function changeQty(id, delta) {
    const idx = cart.findIndex(c => c.id === id);
    if (idx === -1) return;
    cart[idx].qty += delta;
    if (cart[idx].qty <= 0) cart.splice(idx, 1);
    saveCart();
    renderProducts();
    updateCartUI();
    updateModalButton();
  }

  function updateCartUI() {
    const pill = document.getElementById("saCartPill");
    const countEl = document.getElementById("saCartCount");
    const itemsEl = document.getElementById("saCartItems");
    const totalEl = document.getElementById("saCartTotal");

    const totalQty = cart.reduce((s, c) => s + c.qty, 0);
    const totalAmt = cart.reduce((s, c) => s + c.qty * Number(c.price || 0), 0);

    if (countEl) countEl.textContent = String(totalQty);
    if (pill) pill.style.display = totalQty > 0 ? "inline-flex" : "none";
    if (totalEl) totalEl.textContent = formatINR(totalAmt);

    if (!itemsEl) return;
    if (cart.length === 0) {
      itemsEl.innerHTML = '<p style="color:#64748b;text-align:center;padding:32px 12px;margin:0">' + esc(t("emptyCart")) + "</p>";
      return;
    }

    itemsEl.innerHTML = cart.map(c => (
      '<div class="sa-cart-item">' +
        '<img src="' + esc(c.image) + '" alt="' + esc(c.title) + '">' +
        '<div class="sa-cart-item-info">' +
          "<h4>" + esc(c.title) + "</h4>" +
          "<span>" + esc(formatINR(c.price)) + "</span>" +
        "</div>" +
        '<div class="sa-qty-ctrl">' +
          '<button type="button" data-qty-id="' + c.id + '" data-delta="-1" aria-label="Decrease quantity">&minus;</button>' +
          "<strong>" + c.qty + "</strong>" +
          '<button type="button" data-qty-id="' + c.id + '" data-delta="1" aria-label="Increase quantity">+</button>' +
        "</div>" +
      "</div>"
    )).join("");

    itemsEl.querySelectorAll("[data-qty-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        changeQty(Number(btn.getAttribute("data-qty-id")), Number(btn.getAttribute("data-delta")));
      });
    });
  }

  function renderProducts() {
    const grid = document.getElementById("saProductsGrid");
    if (!grid) return;

    const filtered = products.filter(p => matchesCategory(p, activeCategory));
    if (filtered.length === 0) {
      grid.innerHTML = '<div class="sa-loader"><span>No products found in this category.</span></div>';
      return;
    }

    grid.innerHTML = filtered.map(p => {
      const added = isInCart(p.id);
      return (
        '<article class="sa-card" data-product-id="' + p.id + '">' +
          '<div class="sa-card-media">' +
            '<img src="' + esc(p.image) + '" alt="' + esc(p.title) + '" loading="lazy">' +
          "</div>" +
          '<div class="sa-card-panel">' +
            '<h3 class="sa-card-title">' + esc(p.title) + "</h3>" +
            '<div class="sa-card-bottom">' +
              '<span class="sa-card-price">' + esc(formatINR(p.price)) + "</span>" +
              '<button type="button" class="sa-quick-add' + (added ? " added" : "") + '" data-add-id="' + p.id + '">' +
                esc(added ? t("added") : t("quickAdd")) +
              "</button>" +
            "</div>" +
          "</div>" +
        "</article>"
      );
    }).join("");

    grid.querySelectorAll("[data-add-id]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = Number(btn.getAttribute("data-add-id"));
        const prod = products.find(p => p.id === id);
        if (prod) addToCart(prod);
      });
    });

    grid.querySelectorAll(".sa-card").forEach(card => {
      card.addEventListener("click", () => {
        const id = Number(card.getAttribute("data-product-id"));
        openProductModal(id);
      });
    });
  }

  function renderFaqs() {
    const host = document.getElementById("saAccordion");
    if (!host) return;
    const list = I18N[lang].faqs || I18N.en.faqs;
    host.innerHTML = list.map((item, idx) => (
      '<div class="sa-acc-item' + (idx === 0 ? " open" : "") + '">' +
        '<button type="button" class="sa-acc-trigger" aria-expanded="' + (idx === 0 ? "true" : "false") + '">' +
          "<span>" + esc(item.q) + "</span>" +
          '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>' +
        "</button>" +
        '<div class="sa-acc-content">' + esc(item.a) + "</div>" +
      "</div>"
    )).join("");

    host.querySelectorAll(".sa-acc-trigger").forEach(btn => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".sa-acc-item");
        const isOpen = item.classList.contains("open");
        host.querySelectorAll(".sa-acc-item").forEach(el => {
          el.classList.remove("open");
          const tr = el.querySelector(".sa-acc-trigger");
          if (tr) tr.setAttribute("aria-expanded", "false");
        });
        if (!isOpen) {
          item.classList.add("open");
          btn.setAttribute("aria-expanded", "true");
        }
      });
    });
  }

  function openProductModal(id) {
    const prod = products.find(p => p.id === id);
    if (!prod) return;
    activeModalProductId = id;
    document.getElementById("saModalImg").src = prod.image;
    document.getElementById("saModalImg").alt = prod.title;
    document.getElementById("saModalCat").textContent = prod.category || "";
    document.getElementById("saModalTitle").textContent = prod.title;
    document.getElementById("saModalPrice").textContent = formatINR(prod.price) + (prod.price_unit ? " / " + prod.price_unit : "");
    document.getElementById("saModalDesc").textContent = prod.description || "";
    const meta = [];
    if (prod.brand) meta.push("<div><strong>Brand:</strong> " + esc(prod.brand) + "</div>");
    if (prod.composition) meta.push("<div><strong>Composition:</strong> " + esc(prod.composition) + "</div>");
    if (prod.seller_name) meta.push("<div><strong>Source:</strong> " + esc(prod.seller_name) + (prod.location ? " (" + esc(prod.location) + ")" : "") + "</div>");
    if (prod.price_source) meta.push("<div><strong>Price Basis:</strong> " + esc(prod.price_source) + "</div>");
    document.getElementById("saModalMeta").innerHTML = meta.join("");
    updateModalButton();
    document.getElementById("saProductModal").style.display = "flex";
  }

  function updateModalButton() {
    const btn = document.getElementById("saModalAddBtn");
    if (!btn || !activeModalProductId) return;
    const added = isInCart(activeModalProductId);
    btn.textContent = added ? t("added") : t("quickAdd");
    btn.classList.toggle("added", added);
  }

  function closeProductModal() {
    document.getElementById("saProductModal").style.display = "none";
    activeModalProductId = null;
  }

  function applyLanguage() {
    localStorage.setItem("sa_products_lang", lang);
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(el => {
      const k = el.getAttribute("data-i18n");
      if (I18N[lang][k]) el.textContent = I18N[lang][k];
    });
    const langLabel = document.getElementById("saLangLabel");
    if (langLabel) langLabel.textContent = t("langSwitch");
    renderFaqs();
    renderProducts();
    updateCartUI();
    updateModalButton();
  }

  function openCart() {
    document.getElementById("saCartBackdrop").style.display = "block";
    document.getElementById("saCartDrawer").style.display = "flex";
  }

  function closeCart() {
    document.getElementById("saCartBackdrop").style.display = "none";
    document.getElementById("saCartDrawer").style.display = "none";
  }

  async function loadProducts() {
    try {
      const res = await fetch("/api/public/products");
      const data = await res.json();
      if (data && Array.isArray(data.products)) {
        products = data.products;
        if (data.support_phone) {
          const ph = document.getElementById("saSupportPhone");
          if (ph) ph.textContent = data.support_phone;
        }
        if (data.whatsapp_number) {
          const waHref = "https://wa.me/" + encodeURIComponent(data.whatsapp_number);
          const wa1 = document.getElementById("saWhatsappLink");
          const wa2 = document.getElementById("saFooterWa");
          if (wa1) wa1.href = waHref;
          if (wa2) wa2.href = waHref;
        }
      }
    } catch (err) {
      const grid = document.getElementById("saProductsGrid");
      if (grid) {
        grid.innerHTML = '<div class="sa-loader"><span>Unable to load products right now. Please refresh.</span></div>';
      }
      return;
    }
    renderProducts();
  }

  // Wire UI events
  document.getElementById("saLangToggle").addEventListener("click", () => {
    lang = lang === "en" ? "kn" : "en";
    applyLanguage();
  });

  document.getElementById("saBurger").addEventListener("click", () => {
    document.getElementById("saMobileMenu").classList.toggle("open");
  });

  document.querySelectorAll("#saMobileMenu a").forEach(a => {
    a.addEventListener("click", () => {
      document.getElementById("saMobileMenu").classList.remove("open");
    });
  });

  document.getElementById("saFilterBar").addEventListener("click", (e) => {
    const btn = e.target.closest(".sa-filter-pill");
    if (!btn) return;
    document.querySelectorAll(".sa-filter-pill").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    activeCategory = btn.getAttribute("data-cat") || "ALL";
    renderProducts();
  });

  document.getElementById("saCartPill").addEventListener("click", openCart);
  document.getElementById("saCartClose").addEventListener("click", closeCart);
  document.getElementById("saCartBackdrop").addEventListener("click", closeCart);

  document.getElementById("saModalClose").addEventListener("click", closeProductModal);
  document.getElementById("saModalBackdrop").addEventListener("click", closeProductModal);
  document.getElementById("saModalAddBtn").addEventListener("click", () => {
    const prod = products.find(p => p.id === activeModalProductId);
    if (prod) addToCart(prod);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeProductModal();
      closeCart();
    }
  });

  applyLanguage();
  loadProducts();
})();
