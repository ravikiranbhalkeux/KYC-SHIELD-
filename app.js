/* KYC Shield front end */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const SAMPLE_MESSAGE =
    "URGENT: Your SBI account will be blocked today. Complete KYC immediately to avoid suspension. Click https://sbi-kyc-update.in and enter your account details and OTP. Do not delay.";

  /* ---------- Mobile menu ---------- */
  const toggle = $(".menu-toggle");
  const panel = $("#mobile-panel");
  const closeMenuBtn = $(".mobile-panel-close");
  function setMenu(open) {
    document.body.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    panel.setAttribute("aria-hidden", String(!open));
    const items = $$("li", panel);
    const step = Math.min(60, 400 / Math.max(items.length, 1));
    items.forEach((li, i) => { li.style.transitionDelay = open ? `${i * step}ms` : "0ms"; });
  }
  toggle.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
  if (closeMenuBtn) closeMenuBtn.addEventListener("click", () => setMenu(false));
  $$("a", panel).forEach((a) => a.addEventListener("click", () => setMenu(false)));

  /* ---------- Current nav item ---------- */
  const navLinks = $$(".nav-links a");
  const navIO = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      navLinks.forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("href") === "#" + en.target.id)));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  ["capabilities", "detection", "faq", "safety-guide"].forEach((id) => { const el = document.getElementById(id); if (el) navIO.observe(el); });

  /* ---------- Scroll reveals ---------- */
  const rvIO = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); rvIO.unobserve(en.target); } });
  }, { threshold: 0.12 });
  $$(".rv").forEach((el) => (reduce ? el.classList.add("in") : rvIO.observe(el)));

  /* ---------- Live 5-Mode Bar Chart & Risk Counter Animations ---------- */
  const barChart = $("#live-bar-chart");
  const modeStatusEl = $("#live-mode-status");
  if (barChart) {
    const cols = $$(".bar-col", barChart);
    let activeIdx = 2;
    let paused = false;

    function setBarActive(idx) {
      activeIdx = idx;
      cols.forEach((col, i) => {
        const fill = $(".bar-fill", col);
        const base = Number(col.dataset.base) || 60;
        const on = i === idx;
        col.classList.toggle("is-active", on);
        if (fill) {
          fill.classList.toggle("active", on);
          fill.style.height = `${on ? Math.min(94, base + 12) : base}%`;
        }
      });
      if (modeStatusEl && cols[idx]) {
        modeStatusEl.textContent = `Scanning ${cols[idx].dataset.barName} \u00B7 Gemini + offline`;
      }
    }

    cols.forEach((col, i) => {
      col.addEventListener("mouseenter", () => { paused = true; setBarActive(i); });
      col.addEventListener("mouseleave", () => { paused = false; });
      col.addEventListener("click", () => {
        const m = col.dataset.barMode;
        if (m) openAnalyzer(m, { singleMode: true });
      });
    });

    if (!reduce && cols.length) {
      setInterval(() => {
        if (!paused) setBarActive((activeIdx + 1) % cols.length);
      }, 1800);
    }
  }

  const riskCounter = $("#risk-counter");
  if (riskCounter && !reduce) {
    let animatedRisk = false;
    const riskIO = new IntersectionObserver((entries) => {
      if (animatedRisk || !entries.some((e) => e.isIntersecting)) return;
      animatedRisk = true;
      const start = performance.now();
      const duration = 900;
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        riskCounter.textContent = `${Math.round(40 + eased * 57)}%`;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      riskIO.disconnect();
    }, { threshold: 0.4 });
    riskIO.observe(riskCounter);
  }

  /* ---------- Analyzer Modal Open / Close ---------- */
  const analyzerModal = $("#analyzer-modal");
  const closeAnalyzerBtn = $("#close-analyzer");
  const analyzerTabs = $("#analyzer-tabs");
  const analyzerTitleText = $("#analyzer-title-text");
  const analyzerSubtitle = $("#analyzer-subtitle");
  let lastTriggerEl = null;

  const MODE_INFO = {
    message: {
      title: "SMS & WhatsApp Scanner",
      subtitle: "Paste the suspicious SMS, WhatsApp or email message below"
    },
    screenshot: {
      title: "Screenshot Vision AI",
      subtitle: "Upload or paste a screenshot of the suspicious message"
    },
    link: {
      title: "Look-Alike Link Inspector",
      subtitle: "Paste the suspicious link without opening it"
    },
    call: {
      title: "Vishing Call Analyzer",
      subtitle: "Enter who called you and what they asked you to do"
    },
    qr: {
      title: "UPI QR Code Decoder",
      subtitle: "Upload a QR image to decode safely on your device"
    }
  };

  function openAnalyzer(targetMode = "message", { withSample = false, singleMode = false } = {}) {
    lastTriggerEl = document.activeElement;
    if (mode !== targetMode && result) {
      result.innerHTML = "";
    }
    const tab = $(`.tab[data-mode="${targetMode}"]`) || $("#t-message");
    if (tab) selectTab(tab, false);

    if (analyzerTabs) analyzerTabs.hidden = Boolean(singleMode);
    const info = MODE_INFO[targetMode] || MODE_INFO.message;
    if (analyzerTitleText) {
      analyzerTitleText.textContent = singleMode ? info.title : "What did you receive?";
    }
    if (analyzerSubtitle) {
      analyzerSubtitle.textContent = singleMode ? info.subtitle : "Choose an input channel below, then run check";
    }

    if (withSample && msgInput) {
      msgInput.value = SAMPLE_MESSAGE;
      updateMsgCount();
      showError("");
    }

    if (analyzerModal) {
      analyzerModal.hidden = false;
      analyzerModal.setAttribute("aria-hidden", "false");
      document.body.classList.add("modal-open");
      analyzerModal.scrollTop = 0;
      requestAnimationFrame(() => analyzerModal.classList.add("open"));
    }

    const focusMap = { message: "#msg", link: "#link", call: "#c-num" };
    const focusSel = focusMap[targetMode];
    if (focusSel) {
      setTimeout(() => $(focusSel)?.focus(), 140);
    } else if (closeAnalyzerBtn) {
      setTimeout(() => closeAnalyzerBtn.focus(), 140);
    }
  }

  function closeAnalyzer() {
    if (!analyzerModal || analyzerModal.hidden) return;
    analyzerModal.classList.remove("open");
    analyzerModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    setTimeout(() => {
      if (!analyzerModal.classList.contains("open")) analyzerModal.hidden = true;
    }, 240);
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function") lastTriggerEl.focus();
  }

  if (closeAnalyzerBtn) closeAnalyzerBtn.addEventListener("click", closeAnalyzer);
  if (analyzerModal) {
    analyzerModal.addEventListener("click", (e) => {
      if (e.target === analyzerModal) closeAnalyzer();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (analyzerModal && !analyzerModal.hidden) closeAnalyzer();
      else setMenu(false);
    }
  });

  /* ---------- Message input helpers ---------- */
  const msgInput = $("#msg");
  const msgCount = $("#msg-count");
  const tryExampleBtn = $("#try-example");
  const heroDemoBtn = $("#hero-demo-btn");

  function updateMsgCount() {
    if (!msgInput || !msgCount) return;
    msgCount.textContent = `${msgInput.value.length.toLocaleString()}/6,000`;
  }
  function loadSampleAndFocus() {
    openAnalyzer("message", { withSample: true, singleMode: true });
  }
  if (msgInput) {
    msgInput.addEventListener("input", updateMsgCount);
    updateMsgCount();
  }
  if (tryExampleBtn) tryExampleBtn.addEventListener("click", () => {
    if (msgInput) {
      msgInput.value = SAMPLE_MESSAGE;
      updateMsgCount();
      showError("");
      msgInput.focus();
    }
  });
  if (heroDemoBtn) heroDemoBtn.addEventListener("click", loadSampleAndFocus);

  /* ---------- Capability cards & buttons -> open matching single-mode panel ---------- */
  $$("[data-open-analyzer]").forEach((btn) => {
    btn.addEventListener("click", () => openAnalyzer(btn.dataset.openAnalyzer || "message", { singleMode: false }));
  });

  $$("[data-jump-mode]").forEach((card) => {
    const go = () => openAnalyzer(card.dataset.jumpMode, { singleMode: true });
    card.addEventListener("click", go);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
    });
  });

  $$("[data-jump-target]").forEach((card) => {
    const go = () => document.querySelector(card.dataset.jumpTarget)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    card.addEventListener("click", go);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
    });
  });

  /* ---------- Copy helpline 1930 button ---------- */
  async function copyHelpline(btn) {
    try {
      await navigator.clipboard.writeText("1930");
      toast("Helpline 1930 copied");
      if (btn) {
        const label = $("span:first-child", btn);
        const icon = $("i", btn);
        if (label) label.textContent = "Copied 1930";
        if (icon) icon.className = "ph ph-check";
        setTimeout(() => {
          if (label) label.textContent = "Copy Helpline 1930";
          if (icon) icon.className = "ph ph-copy";
        }, 1800);
      }
    } catch {
      toast("Helpline number is 1930");
    }
  }
  const copy1930Btn = $("#copy-1930");
  if (copy1930Btn) copy1930Btn.addEventListener("click", () => copyHelpline(copy1930Btn));

  /* ---------- Tabs ---------- */
  const tabs = $$(".tab");
  let mode = "message";
  function selectTab(tab, focus) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    mode = tab.dataset.mode;
    if (focus) tab.focus();
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    showError("");
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => selectTab(t));
    t.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") selectTab(tabs[(i + 1) % tabs.length], true);
      if (e.key === "ArrowLeft") selectTab(tabs[(i - 1 + tabs.length) % tabs.length], true);
    });
  });

  /* ---------- Images ---------- */
  const images = { shot: null, qr: null }; // {data, mimeType}
  let qrText = "";

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => reject(new Error("bad image"));
      img.src = url;
    });
  }
  function compress(img, max = 1600) {
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { canvas: c, data: c.toDataURL("image/jpeg", 0.85).split(",")[1], mimeType: "image/jpeg" };
  }
  function decodeQR(img) {
    if (!window.jsQR) return "";
    for (const size of [1000, 600, 1600]) {
      const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const code = window.jsQR(d.data, d.width, d.height, { inversionAttempts: "attemptBoth" });
      if (code && code.data) return code.data;
    }
    return "";
  }

  async function handleFile(kind, file) {
    showError("");
    if (!file) return;
    if (!file.type.startsWith("image/")) return showError("Please choose an image file (PNG or JPG).");
    if (file.size > 15 * 1024 * 1024) return showError("That image is over 15 MB. Try a smaller screenshot.");
    try {
      const { img, url } = await loadImage(file);
      $(`#${kind}-img`).src = url;
      $(`#${kind}-name`).textContent = file.name;
      $(`#${kind}-preview`).classList.add("show");
      const out = compress(img);
      images[kind] = { data: out.data, mimeType: out.mimeType };
      if (kind === "qr") {
        qrText = decodeQR(img);
        const status = $("#qr-status");
        const box = $("#qr-out");
        if (qrText) {
          status.textContent = "Code read";
          box.innerHTML = `<span class="qr-out-label">QR contains:</span> ${escapeHTML(qrText)}`;
        } else {
          status.textContent = "Could not read the code. The AI will try from the image.";
          box.innerHTML = "";
        }
        box.classList.toggle("show", !!qrText);
      }
    } catch {
      showError("We could not open that image. Try another screenshot.");
    }
  }
  function clearFile(kind) {
    images[kind] = null;
    const input = $(`#${kind}`); input.value = "";
    $(`#${kind}-preview`).classList.remove("show");
    if (kind === "qr") { qrText = ""; $("#qr-out").classList.remove("show"); $("#qr-out").innerHTML = ""; }
  }
  ["shot", "qr"].forEach((kind) => {
    $(`#${kind}`).addEventListener("change", (e) => handleFile(kind, e.target.files[0]));
    const drop = $(`#${kind}-drop`);
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("drag"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("drag"); }));
    drop.addEventListener("drop", (e) => handleFile(kind, e.dataTransfer.files[0]));
  });
  $$("[data-clear]").forEach((b) => b.addEventListener("click", () => clearFile(b.dataset.clear)));

  // Paste a screenshot from clipboard while on the Screenshot or QR tab
  document.addEventListener("paste", (e) => {
    if (mode !== "screenshot" && mode !== "qr") return;
    const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith("image/"));
    if (item) handleFile(mode === "qr" ? "qr" : "shot", item.getAsFile());
  });

  /* ---------- Build payload ---------- */
  function buildPayload() {
    const p = { mode };
    if (mode === "message") {
      p.text = $("#msg").value.trim();
      if (p.text.length < 8) return { error: "Paste the message you received first.", field: "#msg" };
    } else if (mode === "screenshot") {
      if (!images.shot) return { error: "Choose a screenshot first." };
      p.image = images.shot;
    } else if (mode === "link") {
      p.link = $("#link").value.trim();
      const ctx = $("#link-ctx").value.trim();
      if (!p.link) return { error: "Paste the link you want to check.", field: "#link" };
      if (!/[a-z0-9-]+\.[a-z]{2,}/i.test(p.link) && !/^\d+\.\d+\.\d+\.\d+/.test(p.link.replace(/^\w+:\/\//, ""))) return { error: "That does not look like a web address. Check it and try again.", field: "#link" };
      if (ctx) p.text = ctx;
    } else if (mode === "call") {
      const asks = $$('input[name="ask"]:checked').map((i) => i.value);
      p.caller = { number: $("#c-num").value.trim(), claimed: $("#c-who").value, asks, said: $("#c-said").value.trim() };
      if (!p.caller.number && !asks.length && !p.caller.said && !p.caller.claimed) return { error: "Tell us at least who called or what they asked.", field: "#c-num" };
    } else if (mode === "qr") {
      if (!images.qr) return { error: "Choose a photo of the QR code first." };
      p.image = images.qr;
      if (qrText) p.qrText = qrText;
      const ctx = $("#qr-ctx").value.trim();
      if (ctx) p.text = ctx;
    }
    return { payload: p };
  }

  /* ---------- Submit ---------- */
  const form = $("#check-form");
  const result = $("#result");
  const submitBtn = $("#submit");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    $$("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    const built = buildPayload();
    if (built.error) {
      showError(built.error);
      if (built.field) { const f = $(built.field); f.setAttribute("aria-invalid", "true"); f.focus(); }
      return;
    }
    showError("");
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>Checking...</span><span class="btn-circle-cyan"><i class="ph ph-hourglass" aria-hidden="true"></i></span>';
    result.innerHTML = `<div class="skel" aria-label="Checking your message"><div class="big"></div><div class="w80"></div><div class="w60"></div><div></div><div class="w80"></div></div>`;
    result.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });

    let data;
    try {
      const r = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(built.payload) });
      data = await r.json().catch(() => ({}));
      if (!r.ok || !data.verdict) throw new Error(data.error || "failed");
    } catch {
      data = offlineCheck(built.payload);
    }
    render(data);
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<span>Check for Scam</span><span class="btn-circle-cyan"><i class="ph ph-arrow-up-right" aria-hidden="true"></i></span>';
  });

  $("#clear-btn").addEventListener("click", () => {
    form.reset();
    clearFile("shot");
    clearFile("qr");
    result.innerHTML = "";
    showError("");
    updateMsgCount();
  });

  function showError(msg) {
    const box = $("#form-error");
    $("span", box).textContent = msg;
    box.classList.toggle("show", !!msg);
  }

  /* ---------- Render result ---------- */
  const VERDICT = {
    scam: { icon: "ph-fill ph-warning-octagon", label: "This is very likely a scam" },
    suspicious: { icon: "ph-fill ph-warning", label: "Be careful, this looks suspicious" },
    looks_safe: { icon: "ph-fill ph-check-circle", label: "No clear scam signs found" }
  };

  function render(d) {
    const v = VERDICT[d.verdict] ? d.verdict : "suspicious";
    const flags = (d.red_flags || [])
      .map((f) => `<li><i class="ph ph-warning" aria-hidden="true"></i><div><q>${escapeHTML(f.flag)}</q><span class="flag-why">${escapeHTML(f.why)}</span></div></li>`)
      .join("");
    const steps = (d.what_to_do_now || []).map((s) => `<li>${escapeHTML(s)}</li>`).join("");
    const report = d.report_summary || "";

    result.innerHTML = `
      <div class="verdict-box v-${v}" role="status">
        <div class="verdict-head">
          <span class="verdict-icon"><i class="${VERDICT[v].icon}" aria-hidden="true"></i></span>
          <div style="flex:1;min-width:0">
            <div class="verdict-title">${VERDICT[v].label}</div>
            <p class="verdict-headline">${escapeHTML(d.headline || "")}</p>
            <div class="meter" role="img" aria-label="Scam risk ${Number(d.risk_score) || 0} out of 100"><span></span></div>
            <div class="facts">
              <span class="tag">Risk ${Number(d.risk_score) || 0} of 100</span>
              ${d.claimed_sender ? `<span class="tag">Pretends to be: ${escapeHTML(d.claimed_sender)}</span>` : ""}
              ${d.scam_type ? `<span class="tag">${escapeHTML(d.scam_type)}</span>` : ""}
            </div>
          </div>
        </div>
      </div>

      ${steps ? `<div class="result-subblock"><h4><i class="ph ph-list-checks" aria-hidden="true"></i>What to do now</h4><ol class="steps-now">${steps}</ol></div>` : ""}

      ${flags ? `<div class="result-subblock"><h4><i class="ph ph-flag" aria-hidden="true"></i>Warning signs we found</h4><ul class="flags">${flags}</ul></div>` : ""}

      ${d.safe_verification ? `<div class="result-subblock"><h4><i class="ph ph-seal-check" aria-hidden="true"></i>How to check safely</h4><p class="safe-text">${escapeHTML(d.safe_verification)}</p></div>` : ""}

      <div class="report-card">
        <h4><i class="ph ph-siren" aria-hidden="true"></i>Report it</h4>
        <p>If you lost money or shared a code, call 1930 now. Every minute counts. To report a fake message, use the note below on cybercrime.gov.in.</p>
        <div class="report-actions">
          <a class="btn btn-danger" href="tel:1930"><i class="ph ph-phone" aria-hidden="true"></i>Call 1930</a>
          <a class="btn btn-glass btn-compact" href="https://cybercrime.gov.in" target="_blank" rel="noopener"><i class="ph ph-arrow-square-out" aria-hidden="true"></i>Open cybercrime.gov.in</a>
          <a class="btn btn-glass btn-compact" href="https://sancharsaathi.gov.in" target="_blank" rel="noopener"><i class="ph ph-arrow-square-out" aria-hidden="true"></i>Report on Sanchar Saathi</a>
        </div>
        <label for="report-text">Complaint note you can copy</label>
        <textarea id="report-text" class="input" readonly>${escapeHTML(report)}</textarea>
        <div class="report-actions">
          <button type="button" class="btn btn-pill-dark" id="copy-report">
            <span>Copy Note</span>
            <span class="btn-circle-cyan"><i class="ph ph-copy" aria-hidden="true"></i></span>
          </button>
        </div>
      </div>

      <p class="result-source"><i class="ph ph-info" aria-hidden="true"></i>${d.source === "gemini" ? "Checked by Google Gemini. AI can make mistakes. When in doubt, call your bank yourself." : "Quick offline check, because the AI check is not available right now. When in doubt, call your bank yourself."}</p>
    `;

    const bar = $(".meter span", result);
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = `scaleX(${(Number(d.risk_score) || 0) / 100})`; }));
    $("#copy-report").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("#report-text").value); toast("Complaint note copied"); }
      catch { $("#report-text").select(); toast("Select the text and copy it"); }
    });
    $(".verdict-box", result).scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2400);
  }

  function escapeHTML(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /* ---------- Offline rule check (used only if the AI is unreachable) ---------- */
  const BANKS = ["sbi", "hdfc", "icici", "axis", "kotak", "pnb", "canara", "bob", "bankofbaroda", "unionbank", "idfc", "yesbank", "indusind", "rbi", "paytm", "phonepe", "gpay", "bhim", "npci"];
  const OFFICIAL = ["onlinesbi.sbi", "sbi.co.in", "sbi.bank.in", "hdfcbank.com", "hdfc.bank.in", "icicibank.com", "icici.bank.in", "axisbank.com", "axis.bank.in", "kotak.com", "kotak.bank.in", "pnbindia.in", "pnb.bank.in", "canarabank.com", "bankofbaroda.in", "unionbankofindia.co.in", "idfcfirstbank.com", "yesbank.in", "indusind.com", "rbi.org.in", "paytm.com", "phonepe.com", "npci.org.in"];
  const RULES = [
    [/\b(otp|one time password|verification code|6 digit)\b/i, "Asks about a code", "Banks never ask for your OTP or any code. Anyone who does is trying to take your money."],
    [/\b(upi )?pin\b|\bcvv\b|\bpassword\b|\bmpin\b|\baccount details\b/i, "Asks for PIN, CVV, password or account details", "No bank or app will ever ask for these through a message. Never share them."],
    [/\b(block(ed)?|suspend(ed|sion)?|deactivat\w*|freez\w*|clos(e|ed))\b/i, "Threat to block your account", "Fear makes people act fast. Real banks give notice through the branch or official app."],
    [/\b(today|immediately|urgent|within \d+ ?(hours|hrs|minutes)|24 ?hrs?|last chance|expire[sd]?|do not delay)\b/i, "Urgent deadline", "A short deadline is a pressure trick to stop you from thinking or checking."],
    [/\bkyc\b|\bpan\b.*\blink|\baadhaar\b/i, "KYC, PAN or Aadhaar update", "KYC and PAN updates are done in the branch or official app, never through a message link."],
    [/(bit\.ly|tinyurl|t\.ly|is\.gd|cutt\.ly|rb\.gy|shorturl|goo\.gl)/i, "Short link hides the real address", "Banks do not send shortened links. You cannot see where it really goes."],
    [/\b(anydesk|teamviewer|quicksupport|rustdesk|\.apk)\b/i, "Asks you to install an app", "Screen sharing apps and APK files let fraudsters see and control your phone."],
    [/(reward|cashback|refund|prize|receive).{0,40}(scan|qr)|(scan|qr).{0,40}(receive|reward|refund|cashback)/i, "Scan to receive money", "Scanning a QR and entering your PIN only sends money. You never scan to receive."],
    [/secret|do not tell|don't tell|stay on (the )?(line|call)/i, "Asks for secrecy", "Fraudsters want you isolated so no one can warn you."]
  ];

  function linkFlags(raw) {
    const out = [];
    let host = "";
    try { host = new URL(/^\w+:\/\//.test(raw) ? raw : "http://" + raw).hostname.toLowerCase(); } catch { return out; }
    if (OFFICIAL.some((d) => host === d || host.endsWith("." + d))) return out;
    if (host.startsWith("xn--") || host.includes(".xn--")) out.push([host, "Uses hidden look alike letters in the address."]);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) out.push([host, "The address is just numbers. Real banks use their name."]);
    if (/\.(xyz|top|live|online|info|site|icu|click|buzz|shop|club|vip|work|support)$/.test(host)) out.push([host, "This address ending is common on throwaway scam sites, not banks."]);
    const bank = BANKS.find((b) => host.replace(/[^a-z]/g, "").includes(b));
    if (bank) out.push([host, `Uses the name "${bank.toUpperCase()}" but is not that bank's official website.`]);
    if (/(kyc|verify|update|secure|login|reward|refund)/.test(host)) out.push([host, "Words like kyc, verify or update in the address are a classic fake site trick."]);
    if (/(bit\.ly|tinyurl|t\.ly|is\.gd|cutt\.ly|rb\.gy)/.test(host)) out.push([host, "Short link hides the real address."]);
    return out;
  }

  function offlineCheck(p) {
    const parts = [p.text, p.link, p.qrText];
    if (p.caller) parts.push(p.caller.claimed, p.caller.said, ...(p.caller.asks || []));
    const text = parts.filter(Boolean).join(" \n ");
    const flags = [];
    RULES.forEach(([re, flag, why]) => { const m = text.match(re); if (m) flags.push({ flag: m[0].trim(), why: `${flag}. ${why}` }); });
    const urls = text.match(/(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?/gi) || [];
    urls.slice(0, 3).forEach((u) => linkFlags(u).forEach(([f, why]) => flags.push({ flag: f, why })));
    if (p.qrText && /^upi:\/\/pay/i.test(p.qrText)) flags.push({ flag: "This QR is a UPI payment request", why: "Scanning it and entering your PIN will send money from your account." });
    if (p.caller && p.caller.number && /^(\+?91)?[\s-]*[6-9]\d{9}$/.test(p.caller.number.replace(/\s/g, "")) && p.caller.claimed) flags.push({ flag: `Call from a personal mobile number claiming to be ${p.caller.claimed}`, why: "Bank staff do not call from personal mobile numbers to verify KYC." });

    const unique = [...new Map(flags.map((f) => [f.flag, f])).values()];
    const n = unique.length;
    const imageOnly = (p.mode === "screenshot" || p.mode === "qr") && !text;
    const score = imageOnly ? 55 : Math.min(97, n === 0 ? 18 : 40 + n * 15);
    const verdict = imageOnly ? "suspicious" : score >= 70 ? "scam" : score >= 40 ? "suspicious" : "looks_safe";

    const steps = verdict === "looks_safe"
      ? ["Still do not share any OTP, PIN or password.", "If it asks you to act, open your bank's official app yourself instead of using the message.", "When unsure, call the number on the back of your card."]
      : ["Do not click the link, call back, scan the code or reply.", "Do not share any OTP, PIN, CVV or password with anyone.", "If you already shared a code or paid, call 1930 and your bank right now.", "Call your bank on the number printed on the back of your card to check.", "Block the sender and report the message on Sanchar Saathi Chakshu."];

    return {
      verdict,
      risk_score: score,
      headline: imageOnly
        ? "We could not read the image offline. Treat it as unsafe until you check with your bank directly."
        : verdict === "scam" ? "This message uses common bank scam tricks. Do not click, call back or share anything."
        : verdict === "suspicious" ? "Some signs look risky. Check with your bank yourself before doing anything."
        : "We did not find common scam signs, but stay careful.",
      claimed_sender: (p.caller && p.caller.claimed) || (BANKS.find((b) => text.toLowerCase().includes(b)) || "Unknown").toUpperCase(),
      scam_type: p.mode === "qr" ? "QR code payment trick" : p.mode === "call" ? "Fake bank call" : p.mode === "link" ? "Fake bank website" : "Fake KYC or bank message",
      red_flags: unique.slice(0, 6),
      what_to_do_now: steps,
      safe_verification: "Open your bank's official app or type the bank's website yourself, or call the customer care number printed on the back of your debit card. Never use a number or link from the message.",
      report_summary: `I received a suspicious ${p.mode === "call" ? "phone call" : p.mode === "qr" ? "QR code" : p.mode === "link" ? "link" : "message"} pretending to be from a bank or KYC team.${p.caller && p.caller.number ? ` Caller number: ${p.caller.number}.` : ""}${p.link ? ` Link: ${p.link}.` : ""}${p.qrText ? ` QR content: ${p.qrText}.` : ""}${p.text ? ` Content: "${p.text.slice(0, 400)}"` : ""}`.trim(),
      source: "offline"
    };
  }
})();
