/* ============================================
   SMART AGRICULTURE - Auth (connects to Python
   Flask backend API). All credentials are stored
   & verified in the central database (hashed).
   ============================================ */

/* ---------- UI helpers ---------- */
function showAlert(type, message) {
  const box = document.getElementById("alertBox");
  if (!box) return;
  box.className = "alert " + type;
  box.innerHTML = (type === "error" ? '<i class="fa-solid fa-circle-exclamation"></i> ' : '<i class="fa-solid fa-circle-check"></i> ') + message;
}
function clearAlert() {
  const box = document.getElementById("alertBox");
  if (box) { box.className = "alert"; box.innerHTML = ""; }
}
function markInvalid(groupId, invalid, customMsg) {
  const g = document.getElementById(groupId);
  if (!g) return;
  g.classList.toggle("invalid", !!invalid);
  if (invalid) g.classList.remove("valid");
  if (customMsg) {
    const err = g.querySelector(".error-msg");
    if (err) err.textContent = customMsg;
  }
}

function markFieldState(groupId, ok, msg, showValid) {
  const g = document.getElementById(groupId);
  if (!g) return;
  g.classList.toggle("invalid", !ok);
  g.classList.toggle("valid", !!(ok && showValid));
  if (!ok && msg) {
    const err = g.querySelector(".error-msg");
    if (err) err.textContent = msg;
  }
}

function setupPasswordToggle(inputSelector, toggleSelector) {
  const toggle = document.querySelector(toggleSelector);
  const pass = document.querySelector(inputSelector);
  if (!toggle || !pass) return;
  toggle.addEventListener("click", () => {
    const show = pass.type === "password";
    pass.type = show ? "text" : "password";
    toggle.className = "fa-solid " + (show ? "fa-eye-slash" : "fa-eye") + " toggle-pass";
  });
}

function togglePassword() {
  setupPasswordToggle("#password", "#togglePass");
  setupPasswordToggle("#confirmPassword", "#toggleConfirmPass");
}

/* ---------- Validation (client-side; backend re-validates) ---------- */
const FARMER_EMAIL_RE = /^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
const FARMER_NAME_RE = /^[A-Za-z\u0C80-\u0CFF]+(?:[ .'-][A-Za-z\u0C80-\u0CFF]+)*\.?$/;
const FARMER_DUMMY_NAMES = new Set(["asdf", "asdfg", "asdfgh", "qwerty", "qwert", "test", "testing", "user", "admin", "farmer", "name", "abc", "abcd", "xyz", "demo", "null", "none", "fake", "sample"]);
const FARMER_COMMON_PASSWORDS = new Set([
  "password", "password1", "password@1", "password@123", "pass@123",
  "admin@123", "farmer@123", "welcome@123", "qwerty@123", "abc@1234",
  "abcd@1234", "12345678", "india@123", "smartagri@1", "smart@123",
  "test@1234", "user@1234", "login@123"
]);
const FARMER_WEAK_SEQS = ["12345", "23456", "34567", "45678", "56789", "qwerty", "asdfg", "abcde"];
const FARMER_SPECIAL_CHARS = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/;

const isEmail = v => {
  const s = String(v || "").trim();
  return !!s && !s.includes("..") && s.length <= 120 && FARMER_EMAIL_RE.test(s);
};
const isPhone = v => {
  const s = String(v || "").trim();
  return /^[6-9]\d{9}$/.test(s) && !/^(\d)\1{9}$/.test(s);
};

function validateFarmerName(rawName) {
  const cleaned = String(rawName || "").trim().replace(/\s+/g, " ");
  if (!cleaned) return { ok: false, msg: "Full name is required" };
  if (cleaned.length < 3 || cleaned.length > 50) return { ok: false, msg: "Full name must be 3–50 characters" };
  if (/\d/.test(cleaned)) return { ok: false, msg: "Full name must contain letters only (no numbers)" };
  if (!FARMER_NAME_RE.test(cleaned)) return { ok: false, msg: "Use letters, spaces, dots, hyphens, or apostrophes only" };
  const lettersOnly = cleaned.replace(/[^A-Za-z\u0C80-\u0CFF]/g, "");
  if (lettersOnly.length < 3) return { ok: false, msg: "Full name must contain at least 3 letters" };
  if (/(.)\1{3,}/i.test(lettersOnly)) return { ok: false, msg: "Enter a proper full name (no repeated dummy letters)" };
  if (FARMER_DUMMY_NAMES.has(lettersOnly.toLowerCase())) return { ok: false, msg: "Please enter your real full name, not a placeholder" };
  return { ok: true, msg: "", cleaned };
}

function validateFarmerLocation(rawLoc) {
  const cleaned = String(rawLoc || "").trim().replace(/\s+/g, " ");
  if (cleaned.length < 3 || cleaned.length > 120) return { ok: false, msg: "Village / Taluk / District is required (3–120 characters)" };
  if (!/[A-Za-z\u0C80-\u0CFF]{2,}/.test(cleaned)) return { ok: false, msg: "Enter a valid place name (letters required)" };
  return { ok: true, msg: "", cleaned };
}

function validateFarmerPhone(phone) {
  const s = String(phone || "").trim();
  if (!s) return { ok: false, msg: "Mobile number is required" };
  if (/[^\d]/.test(s)) return { ok: false, msg: "Phone number must contain digits only (0–9)" };
  if (s.length !== 10) return { ok: false, msg: `Mobile number must be exactly 10 digits (${s.length}/10 entered)` };
  if (!/^[6-9]/.test(s)) return { ok: false, msg: "Indian mobile number must start with 6, 7, 8, or 9" };
  if (/^(\d)\1{9}$/.test(s)) return { ok: false, msg: "Enter a real mobile number (digits cannot all be identical)" };
  return { ok: true, msg: "" };
}

function evaluateFarmerPassword(pass, ctx) {
  const p = String(pass || "");
  const pLow = p.toLowerCase();
  const c = ctx || {};
  const nameTokens = String(c.name || "").toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length >= 3);
  const emailLocal = String(c.email || "").split("@")[0].toLowerCase();
  const phoneDigits = String(c.phone || "").replace(/\D/g, "");
  const containsPersonal =
    nameTokens.some(t => pLow.includes(t)) ||
    (emailLocal.length >= 3 && pLow.includes(emailLocal)) ||
    (phoneDigits.length >= 6 && pLow.includes(phoneDigits.slice(-6)));
  const isCommonOrSeq =
    FARMER_COMMON_PASSWORDS.has(pLow) ||
    /(.)\1{3,}/.test(pLow) ||
    FARMER_WEAK_SEQS.some(seq => pLow.includes(seq));

  const rules = {
    len: p.length >= 8 && p.length <= 20,
    upper: /[A-Z]/.test(p),
    lower: /[a-z]/.test(p),
    num: /\d/.test(p),
    spec: FARMER_SPECIAL_CHARS.test(p),
    space: p.length > 0 && !/\s/.test(p),
    personal: p.length > 0 && !containsPersonal,
    common: p.length > 0 && !isCommonOrSeq
  };
  const passed = Object.values(rules).filter(Boolean).length;
  return { rules, passed, total: 8, containsPersonal, isCommonOrSeq };
}

function validateFarmerPassword(pass, ctx) {
  if (!pass || pass.length === 0) return { ok: false, msg: "Password is required" };
  if (/\s/.test(pass)) return { ok: false, msg: "Password must not contain spaces" };
  if (pass.length < 8) return { ok: false, msg: `Password must be at least 8 characters (${pass.length}/8)` };
  if (pass.length > 20) return { ok: false, msg: `Password cannot exceed 20 characters (${pass.length}/20)` };
  if (!/[A-Z]/.test(pass)) return { ok: false, msg: "Include at least one uppercase letter (A–Z)" };
  if (!/[a-z]/.test(pass)) return { ok: false, msg: "Include at least one lowercase letter (a–z)" };
  if (!/\d/.test(pass)) return { ok: false, msg: "Include at least one number (0–9)" };
  if (!FARMER_SPECIAL_CHARS.test(pass)) return { ok: false, msg: "Include at least one special character (@#$%!*...)" };
  const ev = evaluateFarmerPassword(pass, ctx);
  if (ev.isCommonOrSeq) return { ok: false, msg: "Password is too weak or common (avoid sequences like 12345 or Password@123)" };
  if (ev.containsPersonal) return { ok: false, msg: "Password must not contain your name, email username, or mobile number" };
  return { ok: true, msg: "" };
}

// Keep login password check compatible with older 6-20 char farmer accounts
function validateFarmerLoginPassword(pass) {
  if (!pass || pass.length === 0) return { ok: false, msg: "Password is required" };
  if (/\s/.test(pass)) return { ok: false, msg: "Password must not contain spaces" };
  if (pass.length < 6 || pass.length > 20) return { ok: false, msg: "Password must be 6–20 characters long" };
  return { ok: true, msg: "" };
}

function validateLogin(email, pass) {
  let ok = true;
  const idOk = isEmail(email) || isPhone(email) || /^[a-z0-9_.-]{3,}$/i.test(email);
  markInvalid("group-email", !idOk); if (!idOk) ok = false;
  markInvalid("group-password", pass.length < 6); if (pass.length < 6) ok = false;
  return ok;
}

/* ---------- LOGIN ---------- */
function initLogin(role) {
  togglePassword();
  const form = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passInput = document.getElementById("password");

  if (role === "farmer") {
    // Real-time typing validation for Farmer Login
    if (emailInput) {
      const validateFarmerLoginIdentifier = () => {
        const val = emailInput.value.trim();
        if (!val) {
          markInvalid("group-email", false);
          return { ok: false, msg: "Please enter your 10-digit mobile number or registered email" };
        }
        if (/^\d+$/.test(val)) {
          if (!isPhone(val)) {
            markInvalid("group-email", true, "Enter a valid 10-digit Indian mobile number starting with 6–9");
            return { ok: false, msg: "Enter a valid 10-digit Indian mobile number" };
          }
          markInvalid("group-email", false);
          return { ok: true, msg: "" };
        }
        if (val.includes("@")) {
          if (!isEmail(val)) {
            markInvalid("group-email", true, "Enter a valid email address (e.g. name@domain.com)");
            return { ok: false, msg: "Enter a valid email address" };
          }
          markInvalid("group-email", false);
          return { ok: true, msg: "" };
        }
        markInvalid("group-email", true, "Enter a valid 10-digit mobile number or email address");
        return { ok: false, msg: "Enter a valid 10-digit mobile number or email address" };
      };

      emailInput.addEventListener("input", () => {
        if (emailInput.value.trim()) validateFarmerLoginIdentifier();
        else markInvalid("group-email", false);
      });
      emailInput.addEventListener("blur", validateFarmerLoginIdentifier);
    }

    if (passInput) {
      const validateFarmerLoginPass = () => {
        const val = passInput.value;
        if (!val) {
          markInvalid("group-password", false);
          return { ok: false, msg: "Password is required" };
        }
        const res = validateFarmerLoginPassword(val);
        markInvalid("group-password", !res.ok, res.msg);
        return res;
      };

      passInput.addEventListener("input", () => {
        if (passInput.value) validateFarmerLoginPass();
        else markInvalid("group-password", false);
      });
      passInput.addEventListener("blur", validateFarmerLoginPass);
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAlert();

      const rawIdentifier = emailInput.value.trim();
      const pass = passInput.value;
      let ok = true;

      // Validate Identifier
      if (!rawIdentifier) {
        markInvalid("group-email", true, "Please enter your 10-digit mobile number or registered email");
        ok = false;
      } else if (/^\d+$/.test(rawIdentifier)) {
        if (!isPhone(rawIdentifier)) {
          markInvalid("group-email", true, "Enter a valid 10-digit Indian mobile number starting with 6–9");
          ok = false;
        } else {
          markInvalid("group-email", false);
        }
      } else if (rawIdentifier.includes("@")) {
        if (!isEmail(rawIdentifier)) {
          markInvalid("group-email", true, "Enter a valid email address (e.g. name@domain.com)");
          ok = false;
        } else {
          markInvalid("group-email", false);
        }
      } else {
        markInvalid("group-email", true, "Enter a valid 10-digit mobile number or email address");
        ok = false;
      }

      // Validate Password (keeps 6-20 compatibility for existing accounts)
      const passRes = validateFarmerLoginPassword(pass);
      markInvalid("group-password", !passRes.ok, passRes.msg);
      if (!passRes.ok) ok = false;

      if (!ok) {
        showAlert("error", "Please fix the highlighted errors below.");
        return;
      }

      const { ok: resOk, data } = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ role: "farmer", email: rawIdentifier, password: pass })
      });

      if (!resOk) {
        showAlert("error", data.error || "Login failed. Please check credentials.");
        if ((data.error || "").toLowerCase().includes("password")) {
          markInvalid("group-password", true, data.error);
        }
        return;
      }

      saveSession(data.token, data.user);
      showAlert("success", "Welcome back, " + data.user.name + "! Redirecting to dashboard...");
      setTimeout(() => window.location.href = dashboardFor(data.user.role), 1000);
    });

  } else {
    // Preserve default officer / admin login flow unmodified
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAlert();
      const email = emailInput.value.trim();
      const pass = passInput.value;

      if (!validateLogin(email, pass)) { showAlert("error", "Please fix the highlighted fields."); return; }

      const { ok, data } = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ role, email, password: pass })
      });

      if (!ok) {
        showAlert("error", data.error || "Login failed. Please try again.");
        if ((data.error || "").toLowerCase().includes("password")) markInvalid("group-password", true);
        return;
      }
      saveSession(data.token, data.user);
      showAlert("success", "Welcome back, " + data.user.name + "! Redirecting...");
      setTimeout(() => window.location.href = dashboardFor(data.user.role), 1000);
    });
  }
}

/* ---------- REGISTER ---------- */
function initRegister() {
  togglePassword();
  let selectedRole = "farmer";
  const locationGroup = document.getElementById("group-location");
  const nameInput = document.getElementById("fullname");
  const emailInput = document.getElementById("email");
  const phoneInput = document.getElementById("phone");
  const passInput = document.getElementById("password");
  const confirmInput = document.getElementById("confirmPassword");
  const locationInput = document.getElementById("location");

  function getPwCtx() {
    return {
      name: nameInput ? nameInput.value : "",
      email: emailInput ? emailInput.value : "",
      phone: phoneInput ? phoneInput.value : ""
    };
  }

  function updatePwChecklistUI() {
    const fill = document.getElementById("pwBarFill");
    const lbl = document.getElementById("pwStrengthLabel");
    const list = document.getElementById("pwChecklist");
    const val = passInput ? passInput.value : "";
    if (!fill || !lbl || !list) return;
    const { rules, passed, total } = evaluateFarmerPassword(val, getPwCtx());
    list.querySelectorAll("li[data-rule]").forEach(li => {
      const k = li.getAttribute("data-rule");
      const ok = !!rules[k];
      li.classList.toggle("ok", !!val && ok);
      li.classList.toggle("bad", !!val && !ok);
      const ic = li.querySelector("i");
      if (ic) ic.className = !val ? "fa-regular fa-circle" : (ok ? "fa-solid fa-circle-check" : "fa-solid fa-circle-xmark");
    });
    if (!val) {
      fill.style.width = "0%";
      fill.style.background = "#e2e8f0";
      lbl.textContent = "Password Strength";
      lbl.style.color = "#64748b";
      return;
    }
    const pct = Math.round((passed / total) * 100);
    fill.style.width = pct + "%";
    if (passed <= 3) { fill.style.background = "#dc2626"; lbl.textContent = "Weak"; lbl.style.color = "#dc2626"; }
    else if (passed <= 5) { fill.style.background = "#d97706"; lbl.textContent = "Fair"; lbl.style.color = "#d97706"; }
    else if (passed <= 7) { fill.style.background = "#0284c7"; lbl.textContent = "Good"; lbl.style.color = "#0284c7"; }
    else { fill.style.background = "#16a34a"; lbl.textContent = "Strong ✓"; lbl.style.color = "#15803d"; }
  }

  document.querySelectorAll(".role-option").forEach(opt => {
    opt.addEventListener("click", () => {
      if (opt.dataset.role === "officer") {
        showAlert("error", "Officer/Admin accounts are created ONLY by the Admin. Please contact the System Administrator.");
        return;
      }
      document.querySelectorAll(".role-option").forEach(o => o.classList.remove("active"));
      opt.classList.add("active");
      selectedRole = opt.dataset.role;
      locationGroup.querySelector("input").required = selectedRole === "farmer";
      locationGroup.querySelector("label").innerHTML =
        'Village / District <small style="color:var(--muted)">(' + (selectedRole === "farmer" ? "required for farmers" : "optional") + ")</small>";
      markInvalid("group-location", false);
    });
  });

  // Real-time Full Name validation (letters only, proper length, no digits/symbols/junk)
  if (nameInput) {
    nameInput.addEventListener("input", () => {
      const val = nameInput.value;
      if (!val.trim()) markFieldState("group-fullname", true, "", false);
      else {
        const res = validateFarmerName(val);
        markFieldState("group-fullname", res.ok, res.msg, res.ok);
      }
      if (passInput && passInput.value) updatePwChecklistUI();
    });
    nameInput.addEventListener("blur", () => {
      const res = validateFarmerName(nameInput.value);
      markFieldState("group-fullname", res.ok, res.msg, res.ok);
    });
  }

  // Real-time Email validation
  if (emailInput) {
    emailInput.addEventListener("input", () => {
      const val = emailInput.value.trim();
      if (!val) markFieldState("group-email", true, "", false);
      else markFieldState("group-email", isEmail(val), "Enter a valid email address (e.g. ramesh@gmail.com)", true);
      if (passInput && passInput.value) updatePwChecklistUI();
    });
    emailInput.addEventListener("blur", () => {
      const val = emailInput.value.trim();
      markFieldState("group-email", isEmail(val), val ? "Enter a valid email address (e.g. ramesh@gmail.com)" : "Email address is required", true);
    });
  }

  // Real-time Phone Validation: strictly 10-digit Indian mobile starting with 6-9
  if (phoneInput) {
    phoneInput.addEventListener("input", e => {
      const raw = e.target.value;
      const cleaned = raw.replace(/\D/g, "").slice(0, 10);
      if (raw !== cleaned) {
        e.target.value = cleaned;
      }
      if (!cleaned) {
        markFieldState("group-phone", true, "", false);
      } else {
        const res = validateFarmerPhone(cleaned);
        markFieldState("group-phone", res.ok, res.msg, res.ok);
      }
      if (passInput && passInput.value) updatePwChecklistUI();
    });

    phoneInput.addEventListener("blur", () => {
      const val = phoneInput.value.trim();
      const res = validateFarmerPhone(val);
      markFieldState("group-phone", res.ok, res.msg, res.ok);
    });
  }

  // Real-time Password Validation + Live Strength Meter & Checklist
  if (passInput) {
    passInput.addEventListener("input", () => {
      const val = passInput.value;
      updatePwChecklistUI();
      if (!val) {
        markFieldState("group-password", true, "", false);
      } else if (selectedRole === "farmer") {
        const res = validateFarmerPassword(val, getPwCtx());
        markFieldState("group-password", res.ok, res.msg, res.ok);
      } else {
        markInvalid("group-password", val.length < 6, "Password must be at least 6 characters");
      }
      if (confirmInput && confirmInput.value) {
        const match = confirmInput.value === val;
        markFieldState("group-confirm", match, "Passwords do not match", match);
      }
    });

    passInput.addEventListener("blur", () => {
      const val = passInput.value;
      updatePwChecklistUI();
      if (selectedRole === "farmer") {
        const res = validateFarmerPassword(val, getPwCtx());
        markFieldState("group-password", res.ok, res.msg, res.ok);
      } else {
        markInvalid("group-password", val.length < 6, "Password must be at least 6 characters");
      }
    });
  }

  // Real-time Confirm Password Validation
  if (confirmInput) {
    confirmInput.addEventListener("input", () => {
      const val = confirmInput.value;
      if (!val) {
        markFieldState("group-confirm", true, "", false);
      } else {
        const match = val === passInput.value;
        markFieldState("group-confirm", match, "Passwords do not match", match);
      }
    });

    confirmInput.addEventListener("blur", () => {
      const val = confirmInput.value;
      if (!val) {
        markFieldState("group-confirm", false, "Please confirm your password", false);
      } else {
        const match = val === passInput.value;
        markFieldState("group-confirm", match, "Passwords do not match", match);
      }
    });
  }

  // Real-time Location Validation
  if (locationInput) {
    locationInput.addEventListener("blur", () => {
      if (selectedRole !== "farmer") return;
      const res = validateFarmerLocation(locationInput.value);
      markFieldState("group-location", res.ok, res.msg, res.ok);
    });
  }

  const form = document.getElementById("registerForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlert();

    const name = document.getElementById("fullname").value.trim();
    const phone = phoneInput ? phoneInput.value.trim() : "";
    const email = document.getElementById("email").value.trim();
    const pass = passInput ? passInput.value : "";
    const confirm = confirmInput ? confirmInput.value : "";
    const location = document.getElementById("location").value.trim();
    const terms = document.getElementById("terms").checked;

    let ok = true;
    const nameRes = selectedRole === "farmer" ? validateFarmerName(name) : { ok: name.length >= 3, msg: "Please enter your full name (at least 3 characters)" };
    markFieldState("group-fullname", nameRes.ok, nameRes.msg, nameRes.ok);
    if (!nameRes.ok) ok = false;

    if (selectedRole === "farmer") {
      const phoneRes = validateFarmerPhone(phone);
      markFieldState("group-phone", phoneRes.ok, phoneRes.msg, phoneRes.ok);
      if (!phoneRes.ok) ok = false;
    } else {
      const phoneOk = isPhone(phone);
      markInvalid("group-phone", !phoneOk, "Enter a valid 10-digit mobile number");
      if (!phoneOk) ok = false;
    }

    const emailOk = isEmail(email);
    markFieldState("group-email", emailOk, "Enter a valid email address (e.g. ramesh@gmail.com)", emailOk);
    if (!emailOk) ok = false;

    if (selectedRole === "farmer") {
      updatePwChecklistUI();
      const passRes = validateFarmerPassword(pass, { name, email, phone });
      markFieldState("group-password", passRes.ok, passRes.msg, passRes.ok);
      if (!passRes.ok) ok = false;
    } else {
      const passOk = pass.length >= 6;
      markInvalid("group-password", !passOk, "Password must be at least 6 characters");
      if (!passOk) ok = false;
    }

    const matchOk = confirm === pass && confirm.length > 0;
    markFieldState("group-confirm", matchOk, !confirm ? "Please confirm your password" : "Passwords do not match", matchOk);
    if (!matchOk) ok = false;

    const locRes = selectedRole === "farmer" ? validateFarmerLocation(location) : { ok: true, msg: "" };
    markFieldState("group-location", locRes.ok, locRes.msg, locRes.ok);
    if (!locRes.ok) ok = false;

    document.getElementById("group-terms").style.color = terms ? "" : "var(--error)";
    if (!terms) ok = false;

    if (!ok) {
      showAlert("error", "Please fix the highlighted fields below.");
      return;
    }

    const { ok: resOk, status, data } = await api("/api/register", {
      method: "POST",
      body: JSON.stringify({ role: selectedRole, name, phone, email, password: pass, location, terms: true })
    });

    if (!resOk) {
      if (status === 409) {
        if ((data.error || "").toLowerCase().includes("phone")) {
          markInvalid("group-phone", true, data.error);
        } else {
          markInvalid("group-email", true, data.error);
        }
      }
      showAlert("error", data.error || "Registration failed. Please try again.");
      return;
    }

    showAlert("success", data.message + " Redirecting to login...");
    setTimeout(() => window.location.href = selectedRole + "-login", 1600);
  });
}
