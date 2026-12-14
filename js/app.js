(() => {
  "use strict";
  const CFG = window.XERO_CONFIG || {}, FB = window.XERO_FALLBACK || { products: [], services: [] };
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isTrue = v => v === true || String(v).toUpperCase() === "TRUE";
  const isOff = v => v === false || String(v).toUpperCase() === "FALSE";

  const normProduct = p => ({
    id: String(p.id), name: String(p.name || ""), category: String(p.category || "Other"), brand: String(p.brand || ""),
    icon: p.icon || "📦", image: p.image || "", tagline: p.tagline || "", description: p.description || "",
    highlights: String(p.highlights || "").split("|").map(s => s.trim()).filter(Boolean),
    specs: String(p.specs || "").split("|").map(s => { const i = s.indexOf(":"); return i < 0 ? null : [s.slice(0, i).trim(), s.slice(i + 1).trim()]; }).filter(Boolean),
    featured: isTrue(p.featured), active: !isOff(p.active), order: Number(p.order) || 999
  });
  const normService = s => ({ icon: s.icon || "✔️", title: s.title || "", description: s.description || "", active: !isOff(s.active), order: Number(s.order) || 999 });

  async function loadData() {
    let raw = FB;
    if (CFG.API_URL) {
      try {
        const key = "xg_cache_v1", c = JSON.parse(sessionStorage.getItem(key) || "null");
        if (c && Date.now() - c.t < (CFG.CACHE_MINUTES || 5) * 60000) raw = c.d;
        else {
          const r = await fetch(CFG.API_URL + "?action=all"), j = await r.json();
          if (j.ok) { raw = j.data; try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d: raw })); } catch (_) {} }
        }
      } catch (e) { console.warn("Google Sheets unavailable, using built-in data.", e); }
    }
    const by = (a, b) => a.order - b.order;
    return {
      products: (raw.products || []).map(normProduct).filter(p => p.active && p.id && p.name).sort(by),
      services: (raw.services || []).map(normService).filter(s => s.active && s.title).sort(by)
    };
  }

  const media = p => `<div class="xg-media">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" data-ph="${esc(p.icon)}">` : `<span class="ph" aria-hidden="true">${p.icon}</span>`}</div>`;
  const productCard = p => `<div class="col-sm-6 col-lg-4"><a class="xg-card" href="product.html?id=${encodeURIComponent(p.id)}">${media(p)}<span class="xg-badge">${esc(p.category)}</span><h3 class="h5 mt-1">${esc(p.name)}</h3><p>${esc(p.tagline)}</p><span class="more">View details</span></a></div>`;
  const serviceCard = s => `<div class="col-md-6 col-lg-4"><div class="xg-card"><div class="xg-ico" aria-hidden="true">${s.icon}</div><h3 class="h5">${esc(s.title)}</h3><p>${esc(s.description)}</p></div></div>`;

  document.addEventListener("error", e => {
    const t = e.target;
    if (!t || t.tagName !== "IMG") return;
    if (t.dataset.ph) { const s = document.createElement("span"); s.className = "ph"; s.textContent = t.dataset.ph; t.replaceWith(s); }
    else if (t.dataset.fallback && !t.dataset.done) { t.dataset.done = 1; t.src = t.dataset.fallback; }
  }, true);

  function toast(msg, ok = true) {
    const el = $("#xgToast"); if (!el) return alert(msg);
    el.className = "toast align-items-center border-0 text-bg-" + (ok ? "success" : "danger");
    $(".toast-body", el).textContent = msg;
    bootstrap.Toast.getOrCreateInstance(el, { delay: 6000 }).show();
  }

  async function submitInquiry(form) {
    const d = Object.fromEntries(new FormData(form));
    if (d.website_url) return;                       // honeypot: bots fill this in
    const payload = { name: d.name, company: d.company, phone: d.phone, email: d.email, interest: d.interest, type: d.type, message: d.message, source: document.body.dataset.theme, page: location.pathname.split("/").pop() + location.search };
    const btn = $("button[type=submit]", form), label = btn.textContent;
    btn.disabled = true; btn.textContent = "Sending…";
    const mailto = () => { location.href = `mailto:${CFG.EMAIL}?subject=${encodeURIComponent((d.type || "Inquiry") + ": " + (d.interest || ""))}&body=${encodeURIComponent(`Name: ${d.name}\nCompany: ${d.company}\nPhone: ${d.phone}\nEmail: ${d.email}\nInterested in: ${d.interest}\n\n${d.message}`)}`; };
    try {
      if (!CFG.API_URL) { mailto(); toast("Opening your email app to send the message."); }
      else {
        const r = await fetch(CFG.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || "Request failed");
        toast("Thank you! We received your message and will call you back on the next business day.");
        form.reset(); form.classList.remove("was-validated");
        const m = form.closest(".modal"); if (m) bootstrap.Modal.getInstance(m)?.hide();
      }
    } catch (err) {
      console.warn(err); toast("We couldn’t send that online. Opening your email app instead.", false); mailto();
    } finally { btn.disabled = false; btn.textContent = label; }
  }

  function bindForms(prefill) {
    $$("form[data-inquiry]").forEach(f => {
      if (prefill && f.elements.interest && !f.elements.interest.value) f.elements.interest.value = prefill;
      f.addEventListener("submit", e => {
        e.preventDefault();
        if (!f.checkValidity()) { f.classList.add("was-validated"); return; }
        submitInquiry(f);
      });
    });
  }

  function pageHome(D) {
    const f = D.products.filter(p => p.featured).slice(0, 6);
    $("#featuredGrid").innerHTML = (f.length ? f : D.products.slice(0, 6)).map(productCard).join("");
    $("#servicesGrid").innerHTML = D.services.map(serviceCard).join("");
  }

  function pageProducts(D) {
    const grid = $("#productGrid"), chips = $("#chips"), q = $("#q");
    const cats = ["All", ...new Set(D.products.map(p => p.category))];
    let cat = new URLSearchParams(location.search).get("cat") || "All"; if (!cats.includes(cat)) cat = "All";
    chips.innerHTML = cats.map(c => `<button type="button" class="xg-chip" data-c="${esc(c)}">${esc(c)}</button>`).join("");
    const draw = () => {
      $$(".xg-chip", chips).forEach(b => { const on = b.dataset.c === cat; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on); });
      const t = q.value.trim().toLowerCase();
      const L = D.products.filter(p => (cat === "All" || p.category === cat) && (!t || [p.name, p.brand, p.category, p.tagline, p.description].join(" ").toLowerCase().includes(t)));
      $("#count").textContent = `${L.length} of ${D.products.length} products`;
      grid.innerHTML = L.length ? L.map(productCard).join("") : `<div class="col-12 text-center py-5"><h3>No products match your search</h3><p class="xg-mu">Clear the filters, or call us at ${esc(CFG.PHONE)} and we’ll help you find the right equipment.</p></div>`;
    };
    chips.addEventListener("click", e => { const b = e.target.closest(".xg-chip"); if (b) { cat = b.dataset.c; draw(); } });
    q.addEventListener("input", draw); draw();
  }

  function pageProduct(D) {
    const id = new URLSearchParams(location.search).get("id"), p = D.products.find(x => x.id === id), box = $("#productDetail");
    if (!p) { box.innerHTML = `<div class="text-center py-5"><h1 class="h2">We couldn’t find that product</h1><p class="xg-mu">It may have been renamed or removed.</p><a class="btn-xg" href="products.html">Browse all products</a></div>`; return; }
    document.title = `${p.name} | Xerografix Business Products and Services, Inc.`;
    $("#crumbName").textContent = p.name;
    box.innerHTML = `<div class="row g-5 align-items-start"><div class="col-lg-6">${media(p)}</div><div class="col-lg-6">
      <span class="xg-badge">${esc(p.brand)} · ${esc(p.category)}</span><h1 class="h1 mt-1" style="font-size:clamp(1.9rem,4vw,2.8rem)">${esc(p.name)}</h1>
      <p class="fw-bold fs-5">${esc(p.tagline)}</p><p>${esc(p.description)}</p>
      ${p.highlights.length ? `<ul class="xg-ck">${p.highlights.map(h => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
      <div class="d-flex flex-wrap gap-3 mt-4"><button class="btn-xg" data-bs-toggle="modal" data-bs-target="#inquiryModal">Request a quote or demo</button><a class="btn-xg-o" href="tel:0472502043">Call (047) 250 2043</a></div></div></div>
      <div class="mt-5"><h2 class="h3 mb-3">Specifications</h2><div class="xg-card"><table class="xg-spec">${p.specs.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join("")}</table></div></div>`;
    $("#modalProduct").value = p.name;
    const rel = D.products.filter(x => x.id !== p.id && x.category === p.category).concat(D.products.filter(x => x.category !== p.category)).slice(0, 3);
    $("#relatedGrid").innerHTML = rel.map(productCard).join("");
    $("#ctaTitle").textContent = `Interested in the ${p.name}?`;
  }

  function nav() {
    const cur = location.pathname.split("/").pop() || "index.html";
    $$(".xg-nav .nav-link").forEach(a => { const h = a.getAttribute("href"); const on = h === cur || (cur === "product.html" && h === "products.html"); a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "page"); });
    $$("[data-year]").forEach(e => e.textContent = new Date().getFullYear());
  }

  document.addEventListener("DOMContentLoaded", async () => {
    nav();
    const page = document.body.dataset.page, prefill = new URLSearchParams(location.search).get("product");
    if (page === "contact") bindForms(prefill); else bindForms();
    if (!["home", "products", "product"].includes(page)) return;
    const D = await loadData();
    const hi = $("#heroImg");
    if (hi) { const p = D.products.find(x => x.id === hi.dataset.hero && x.image) || D.products.find(x => x.image); if (p) { hi.src = p.image; hi.alt = p.name; } }
    ({ home: pageHome, products: pageProducts, product: pageProduct })[page](D);
  });
})();
