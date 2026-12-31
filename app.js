/* Product cards, quantity prices, cart and WhatsApp orders. */
const CATEGORY_ORDER = ["Juguetes y colección", "Papelería y K-pop", "Accesorios y moda", "Belleza y cuidado", "Mascotas", "Hogar y otros"];

const mobileMenuButton = document.querySelector("#mobile-menu-toggle");
const topbar = document.querySelector(".topbar");
mobileMenuButton?.addEventListener("click", () => {
  const isOpen = topbar.classList.toggle("menu-open");
  mobileMenuButton.setAttribute("aria-expanded", String(isOpen));
  mobileMenuButton.setAttribute("aria-label", isOpen ? "Cerrar menú" : "Abrir menú");
});
document.querySelectorAll("#main-navigation a").forEach(link => link.addEventListener("click", () => {
  topbar.classList.remove("menu-open");
  mobileMenuButton?.setAttribute("aria-expanded", "false");
  mobileMenuButton?.setAttribute("aria-label", "Abrir menú");
}));

async function initializeStore() {
  document.querySelector("#product-grid").innerHTML = '<div class="empty-state"><strong>Cargando el catálogo Caramelin… 🌷</strong></div>';

  let PRODUCTS;
  try {
    const response = await fetch("productos.json", { cache: "no-store" });
    if (!response.ok) throw new Error("No se encontró productos.json");
    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error("El catálogo debe ser una lista de productos");

    PRODUCTS = entries
      .filter(entry => entry && entry.active !== false)
      .map(entry => {
        const id = String(entry.id || "").trim();
        const name = String(entry.name || "").trim();
        const image = String(entry.image || "").trim();
        const rawPrice = entry.unitPrice;
        const unitPrice = rawPrice === null || rawPrice === undefined || rawPrice === "" ? null : Number(rawPrice);
        const tiers = Array.isArray(entry.tiers) ? entry.tiers.map(tier => ({
          minimum: Number(tier.minimum),
          unitPrice: Number(tier.unitPrice)
        })).filter(tier => Number.isInteger(tier.minimum) && tier.minimum > 0 && Number.isFinite(tier.unitPrice) && tier.unitPrice >= 0) : [];
        return {
          id,
          name,
          category: CATEGORY_ORDER.includes(entry.category) ? entry.category : "Hogar y otros",
          description: String(entry.description || ""),
          unitPrice: Number.isFinite(unitPrice) ? unitPrice : null,
          tiers,
          priceNote: String(entry.priceNote || ""),
          image,
          secondImage: entry.secondImage ? String(entry.secondImage) : null,
          soldOut: ["agotado", "sold-out", "sold_out"].includes(String(entry.stockStatus || "").trim().toLocaleLowerCase("es")) || entry.available === false,
          page: entry.page ?? null
        };
      })
      .filter(product => product.id && product.name && product.image);

    const ids = PRODUCTS.map(product => product.id);
    if (new Set(ids).size !== ids.length) throw new Error("Hay identificadores repetidos en productos.json");
  } catch (error) {
    console.error("No se pudo cargar productos.json:", error);
    document.querySelector("#product-grid").innerHTML = '<div class="empty-state"><strong>No pudimos abrir el catálogo 🌷</strong>Revisa que productos.json esté disponible y vuelve a cargar la página.</div>';
    return;
  }

  const CART_KEY = "caramelin-cart-v1";
  let cart = [];
  try {
    const savedCart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    cart = Array.isArray(savedCart) ? savedCart.filter(item => item && PRODUCTS.some(product => product.id === item.id) && Number.isSafeInteger(item.qty) && item.qty > 0) : [];
  } catch {
    cart = [];
  }
  const selections = {};
  const galleryIndexes = {};
  let activeCategory = "Disponibles";
  const NEW_PRODUCT_WINDOW_MS = 24 * 60 * 60 * 1000;
  const isNewProduct = product => {
    const createdAt = Date.parse(product?.createdAt || "");
    const age = Date.now() - createdAt;
    return Number.isFinite(createdAt) && age >= 0 && age < NEW_PRODUCT_WINDOW_MS;
  };
  let noveltyTimer = null;
  const grid = document.querySelector("#product-grid");
  const search = document.querySelector("#search");
  const categoryFilters = document.querySelector("#category-filters");
  const soldOutTeaser = document.querySelector("#sold-out-teaser");
  const catalogResults = document.querySelector("#catalog-results");
  const whatsappChoice = document.querySelector("#whatsapp-choice");
  const productDetail = document.querySelector("#product-detail-dialog");
  const photoZoom = document.querySelector("#photo-zoom-dialog");
  let detailProductId = null, detailQuantity = 1, detailGalleryIndex = 0;
  let pendingWhatsAppMessage = "Hola, Caramelin. Quisiera hacer una consulta.";
  const money = value => `S/ ${Number(value).toFixed(2)}`;
  const escapeHtml = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const escapeAttr = escapeHtml;
  const normalizeSearch = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  
  function priceFor(product, quantity) {
    const tier = [...product.tiers].filter(item => quantity >= item.minimum).sort((a, b) => b.minimum - a.minimum)[0];
    return tier ? tier.unitPrice : product.unitPrice;
  }
  function quantityLabel(quantity) { return `${quantity} ${quantity === 1 ? "unidad" : "unidades"}`; }
  function priceSummary(product, quantity) {
    const unit = priceFor(product, quantity);
    if (unit === null) {
      const nextAvailableTier = [...product.tiers].filter(tier => tier.minimum > quantity).sort((a, b) => a.minimum - b.minimum)[0];
      if (nextAvailableTier) return `Precio por unidad: consultar · Mayor desde ${nextAvailableTier.minimum}: ${money(nextAvailableTier.unitPrice)} c/u`;
      return product.priceNote;
    }
    const nextTier = [...product.tiers].filter(tier => tier.minimum > quantity && tier.unitPrice < unit).sort((a, b) => a.minimum - b.minimum)[0];
    const unitLabel = `${money(unit)} c/u`;
    const nextLabel = nextTier ? ` · Mayor desde ${nextTier.minimum}: ${money(nextTier.unitPrice)} c/u` : "";
    return `${unitLabel}${nextLabel}`;
  }
  function priceSummaryMarkup(product, quantity) {
    const unit = priceFor(product, quantity);
    if (unit === null) {
      const nextTier = [...product.tiers].filter(tier => tier.minimum > quantity).sort((a, b) => a.minimum - b.minimum)[0];
      if (nextTier) return `<span class="price-current"><strong>Consultar</strong><small>precio por unidad</small></span><span class="price-wholesale"><span>Por mayor desde ${nextTier.minimum}</span><strong>${money(nextTier.unitPrice)} c/u</strong></span>`;
      return `<span class="price-note">${escapeHtml(product.priceNote || "Consultar precio")}</span>`;
    }
    const nextTier = [...product.tiers].filter(tier => tier.minimum > quantity && tier.unitPrice < unit).sort((a, b) => a.minimum - b.minimum)[0];
    return `<span class="price-current"><strong>${money(unit)}</strong><small>por unidad</small></span>${nextTier ? `<span class="price-wholesale"><span>Por mayor desde ${nextTier.minimum}</span><strong>${money(nextTier.unitPrice)} c/u</strong></span>` : ""}`;
  }
  function renderProducts() {
    const q = normalizeSearch(search.value.trim());
    const found = PRODUCTS.filter(p => {
      const inCategory = activeCategory === "Agotados"
        ? p.soldOut
        : activeCategory === "Novedades"
          ? !p.soldOut && isNewProduct(p)
          : activeCategory === "Disponibles"
            ? !p.soldOut
            : !p.soldOut && p.category === activeCategory;
      return inCategory && normalizeSearch(`${p.name} ${p.description || ""}`).includes(q);
    }).sort((a, b) => {
      const aNew = isNewProduct(a), bNew = isNewProduct(b);
      if (aNew !== bNew) return aNew ? -1 : 1;
      if (aNew && bNew) return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return 0;
    });
    catalogResults.textContent = ` ${found.length} ${found.length === 1 ? "producto" : "productos"}${q ? " encontrados" : activeCategory === "Agotados" ? " agotados" : activeCategory === "Novedades" ? " nuevos" : activeCategory === "Disponibles" ? " disponibles" : " disponibles en esta categoría"}`;
    if (!found.length) {
      const noProductsMatch = Boolean(q) || activeCategory !== "Agotados" && activeCategory !== "Disponibles";
      const emptyTitle = activeCategory === "Agotados" && !q ? "¡Qué buena noticia! 🌷" : "Estamos preparando algo bonito 🌷";
      const emptyMessage = activeCategory === "Agotados" && !q
        ? "No hay productos agotados para mostrar ahora."
        : activeCategory === "Disponibles" && !q && PRODUCTS.length
          ? "Por ahora no hay productos disponibles. Puedes revisar la sección de agotados."
          : noProductsMatch && PRODUCTS.length ? "No encontramos productos con esa búsqueda." : "Pronto estará aquí el catálogo Caramelin. Escríbenos por WhatsApp para consultar los productos disponibles.";
      grid.innerHTML = `<div class="empty-state"><strong>${emptyTitle}</strong>${emptyMessage}</div>`;
      return;
    }
    grid.innerHTML = found.map(p => {
      const quantity = selections[p.id] || 1;
      const categoryLabel = `<p class="product-category">${escapeHtml(p.category)}</p>`;
      const description = p.description ? `<p class="product-description">${escapeHtml(p.description)}</p>` : "";
      const newBadge = isNewProduct(p) ? `<span class="new-badge">Novedad</span>` : "";
      const soldOutBadge = p.soldOut ? `<span class="sold-out-badge">AGOTADO</span>` : "";
      const availability = p.soldOut
        ? `<p class="availability-note is-sold-out"><span aria-hidden="true">●</span> Agotado por ahora</p>`
        : `<p class="availability-note"><span aria-hidden="true">●</span> Confirma disponibilidad al pedir</p>`;
      const gallery = p.secondImage ? `<button class="photo-arrow photo-prev" data-gallery-change="${escapeAttr(p.id)}" data-delta="-1" aria-label="Ver foto anterior">‹</button><span class="photo-count" data-gallery-count="${escapeAttr(p.id)}">1 / 2</span><button class="photo-arrow photo-next" data-gallery-change="${escapeAttr(p.id)}" data-delta="1" aria-label="Ver segunda foto">›</button>` : "";
      const orderControls = p.soldOut
        ? `<div class="product-order is-unavailable"><span>Sin stock disponible</span></div>`
        : `<div class="product-order"><div class="quantity-picker" aria-label="Cantidad"><button data-select-change="${escapeAttr(p.id)}" data-delta="-1" aria-label="Restar una unidad">−</button><span data-select-count="${escapeAttr(p.id)}">${quantity}</span><button data-select-change="${escapeAttr(p.id)}" data-delta="1" aria-label="Sumar una unidad">+</button></div><button class="add-button" data-add="${escapeAttr(p.id)}">Agregar</button></div>`;
      return `<article class="product-card${p.soldOut ? " is-sold-out" : ""}" data-open-product="${escapeAttr(p.id)}" tabindex="0" aria-label="Abrir producto: ${escapeAttr(p.name)}${p.soldOut ? ", agotado" : ""}"><div class="product-photo">${newBadge}${soldOutBadge}<img data-product-image="${escapeAttr(p.id)}" src="${escapeAttr(p.image)}" alt="${escapeAttr(p.name)}" loading="lazy">${gallery}</div><div class="product-info">${categoryLabel}<h3>${escapeHtml(p.name)}</h3>${description}<div class="product-price-detail" data-price-for="${escapeAttr(p.id)}">${priceSummaryMarkup(p, quantity)}</div>${availability}${orderControls}</div></article>`;
    }).join("");
    grid.querySelectorAll("[data-select-change]").forEach(b => b.addEventListener("click", () => changeSelection(b.dataset.selectChange, Number(b.dataset.delta))));
    grid.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => add(b.dataset.add)));
    grid.querySelectorAll("[data-gallery-change]").forEach(b => b.addEventListener("click", () => changeGallery(b.dataset.galleryChange, Number(b.dataset.delta))));
  }
  function renderProductDetail() {
    const p = PRODUCTS.find(item => item.id === detailProductId); if (!p) return;
    const photos = [p.image, ...(p.secondImage ? [p.secondImage] : [])];
    detailGalleryIndex = ((detailGalleryIndex % photos.length) + photos.length) % photos.length;
    document.querySelector("#detail-image").src = photos[detailGalleryIndex];
    document.querySelector("#detail-image").alt = `${p.name} · foto ${detailGalleryIndex + 1}`;
    document.querySelector("#detail-photo-count").textContent = photos.length > 1 ? `${detailGalleryIndex + 1} / ${photos.length}` : "";
    document.querySelector("#detail-prev").hidden = photos.length < 2;
    document.querySelector("#detail-next").hidden = photos.length < 2;
    document.querySelector("#detail-category").textContent = p.category;
    document.querySelector("#detail-title").textContent = p.name;
    document.querySelector("#detail-description").textContent = p.description || "Un favorito de Caramelin. Consulta los detalles y disponibilidad al hacer tu pedido.";
    document.querySelector("#detail-price").innerHTML = `${priceSummaryMarkup(p, detailQuantity)}${priceFor(p, detailQuantity) !== null ? `<p class="detail-subtotal">Subtotal por ${quantityLabel(detailQuantity)}: <strong>${money(priceFor(p, detailQuantity) * detailQuantity)}</strong></p>` : ""}`;
    document.querySelector("#detail-quantity").textContent = detailQuantity;
    const availability = document.querySelector("#detail-availability");
    document.querySelector("#detail-gallery").classList.toggle("is-sold-out", p.soldOut);
    availability.classList.toggle("is-sold-out", p.soldOut);
    availability.innerHTML = `<span aria-hidden="true">●</span> ${p.soldOut ? "Agotado por ahora" : "Confirma disponibilidad al pedir"}`;
    document.querySelector("#detail-minus").disabled = p.soldOut;
    document.querySelector("#detail-plus").disabled = p.soldOut;
    const detailAdd = document.querySelector("#detail-add");
    detailAdd.disabled = p.soldOut;
    detailAdd.textContent = p.soldOut ? "Agotado" : "Agregar al carrito";
    document.querySelector("#detail-order").classList.toggle("is-unavailable", p.soldOut);
  }
  function openProductDetail(id) {
    const p = PRODUCTS.find(item => item.id === id); if (!p) return;
    detailProductId = id; detailQuantity = selections[id] || 1; detailGalleryIndex = 0; renderProductDetail();
    if (!productDetail.open) productDetail.showModal();
  }
  grid.addEventListener("click", event => {
    if (event.target.closest("button, a, input")) return;
    const card = event.target.closest("[data-open-product]"); if (card) openProductDetail(card.dataset.openProduct);
  });
  grid.addEventListener("keydown", event => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-open-product]")) { event.preventDefault(); openProductDetail(event.target.dataset.openProduct); }
  });
  document.querySelector("#detail-close").addEventListener("click", () => productDetail.close());
  document.querySelector("#detail-minus").addEventListener("click", () => { detailQuantity = Math.max(1, detailQuantity - 1); renderProductDetail(); });
  document.querySelector("#detail-plus").addEventListener("click", () => { detailQuantity += 1; renderProductDetail(); });
  document.querySelector("#detail-prev").addEventListener("click", () => { detailGalleryIndex -= 1; renderProductDetail(); });
  document.querySelector("#detail-next").addEventListener("click", () => { detailGalleryIndex += 1; renderProductDetail(); });
  document.querySelector("#detail-zoom-trigger").addEventListener("click", () => {
    const detailImage = document.querySelector("#detail-image");
    const zoomImage = document.querySelector("#photo-zoom-image");
    zoomImage.src = detailImage.src;
    zoomImage.alt = detailImage.alt;
    photoZoom.showModal();
  });
  document.querySelector("#photo-zoom-close").addEventListener("click", () => photoZoom.close());
  photoZoom.addEventListener("click", event => { if (event.target === photoZoom) photoZoom.close(); });
  document.querySelector("#detail-add").addEventListener("click", () => { add(detailProductId, detailQuantity); productDetail.close(); });
  soldOutTeaser.addEventListener("click", event => {
    const productButton = event.target.closest("[data-preview-product]");
    if (productButton) {
      openProductDetail(productButton.dataset.previewProduct);
      return;
    }
    if (event.target.closest("[data-show-sold-out]")) {
      activeCategory = "Agotados";
      renderCategoryFilters();
      renderProducts();
      categoryFilters.querySelector('[data-category="Agotados"]')?.focus({ preventScroll: true });
    }
  });
  function renderSoldOutTeaser() {
    const soldOutProducts = PRODUCTS.filter(product => product.soldOut);
    soldOutTeaser.hidden = soldOutProducts.length === 0;
    if (!soldOutProducts.length) {
      soldOutTeaser.innerHTML = "";
      return;
    }
    const previewItems = soldOutProducts.slice(0, 3).map(product =>
      `<button class="sold-out-preview-item" type="button" data-preview-product="${escapeAttr(product.id)}" aria-label="Ver ${escapeAttr(product.name)}, agotado" title="${escapeAttr(product.name)}"><img src="${escapeAttr(product.image)}" alt="" loading="lazy"><span class="sold-out-preview-info"><strong>${escapeHtml(product.name)}</strong><small><i aria-hidden="true"></i> Agotado</small></span></button>`
    ).join("");
    soldOutTeaser.innerHTML = `<div class="sold-out-teaser-copy"><span class="sold-out-teaser-icon" aria-hidden="true">!</span><span><strong>${soldOutProducts.length} agotados</strong><small>Productos sin stock por ahora</small></span></div><div class="sold-out-preview-items">${previewItems}</div><button class="sold-out-teaser-link" type="button" data-show-sold-out>Ver los ${soldOutProducts.length} <span aria-hidden="true">→</span></button>`;
  }
  function renderCategoryFilters() {
    if (activeCategory === "Novedades" && !PRODUCTS.some(product => !product.soldOut && isNewProduct(product))) activeCategory = "Disponibles";
    renderSoldOutTeaser();
    const categories = [
      "Disponibles",
      "Agotados",
      ...(PRODUCTS.some(product => !product.soldOut && isNewProduct(product)) ? ["Novedades"] : []),
      ...CATEGORY_ORDER.filter(category => PRODUCTS.some(product => !product.soldOut && product.category === category))
    ];
    categoryFilters.innerHTML = categories.map(category => {
      const count = category === "Disponibles" ? PRODUCTS.filter(product => !product.soldOut).length
        : category === "Agotados" ? PRODUCTS.filter(product => product.soldOut).length
          : category === "Novedades" ? PRODUCTS.filter(product => !product.soldOut && isNewProduct(product)).length
            : PRODUCTS.filter(product => !product.soldOut && product.category === category).length;
      return `<button class="filter${activeCategory === category ? " active" : ""}" type="button" data-category="${escapeAttr(category)}" aria-pressed="${activeCategory === category}">${escapeHtml(category)} <span>${count}</span></button>`;
    }).join("");
    categoryFilters.querySelectorAll("[data-category]").forEach(button => button.addEventListener("click", () => {
      activeCategory = button.dataset.category;
      renderCategoryFilters();
      renderProducts();
      categoryFilters.querySelector(`[data-category="${activeCategory}"]`)?.focus({ preventScroll: true });
    }));
  }
  function scheduleNoveltyExpiry() {
    clearTimeout(noveltyTimer);
    const now = Date.now();
    const expirations = PRODUCTS.map(product => Date.parse(product.createdAt || "") + NEW_PRODUCT_WINDOW_MS).filter(expiration => Number.isFinite(expiration) && expiration > now);
    if (!expirations.length) return;
    const nextExpiry = Math.min(...expirations);
    noveltyTimer = setTimeout(() => {
      renderCategoryFilters();
      renderProducts();
      scheduleNoveltyExpiry();
    }, Math.min(nextExpiry - now + 20, 2147483647));
  }
  function changeGallery(id, delta) {
    const product = PRODUCTS.find(item => item.id === id);
    if (!product?.secondImage) return;
    const index = ((galleryIndexes[id] || 0) + delta + 2) % 2;
    galleryIndexes[id] = index;
    const image = grid.querySelector(`[data-product-image="${id}"]`);
    const count = grid.querySelector(`[data-gallery-count="${id}"]`);
    if (image) {
      image.src = index ? product.secondImage : product.image;
      image.classList.toggle("showing-second-photo", Boolean(index));
    }
    if (count) count.textContent = `${index + 1} / 2`;
  }
  function changeSelection(id, delta) {
    const product = PRODUCTS.find(p => p.id === id);
    if (!product || product.soldOut) return;
    selections[id] = Math.max(1, (selections[id] || 1) + delta);
    const count = grid.querySelector(`[data-select-count="${id}"]`);
    const price = grid.querySelector(`[data-price-for="${id}"]`);
    if (count) count.textContent = selections[id];
    if (price && product) price.innerHTML = priceSummaryMarkup(product, selections[id]);
  }
  function save() { localStorage.setItem(CART_KEY, JSON.stringify(cart)); renderCart(); }
  function add(id, quantityOverride) {
    const product = PRODUCTS.find(p => p.id === id);
    if (!product || product.soldOut) { showToast("Este producto está agotado por ahora."); return false; }
    const item = cart.find(x => x.id === id);
    const quantity = quantityOverride || selections[id] || 1;
    item ? item.qty += quantity : cart.push({ id, qty: quantity });
    save(); showToast(`${quantityLabel(quantity)} agregada${quantity === 1 ? "" : "s"} a tu carrito ✿`);
    return true;
  }
  function change(id, delta) { const item = cart.find(x => x.id === id); if (!item) return; item.qty += delta; if (item.qty < 1) cart = cart.filter(x => x.id !== id); save(); }
  function remove(id) { cart = cart.filter(x => x.id !== id); save(); }
  function renderCart() {
    const count = cart.reduce((n, x) => n + x.qty, 0);
    document.querySelector("#cart-count").textContent = count;
    document.querySelector("#drawer-count").textContent = `(${count})`;
    document.querySelector("#open-cart").setAttribute("aria-label", `Abrir carrito, ${count} ${count === 1 ? "producto" : "productos"}`);
    const items = cart.map(x => ({ ...x, product: PRODUCTS.find(p => p.id === x.id) })).filter(x => x.product);
    document.querySelector("#cart-items").innerHTML = items.length ? items.map(({ id, qty, product: p }) => {
      const unit = priceFor(p, qty);
      const lineTotal = unit === null ? "" : ` · Total: ${money(unit * qty)}`;
      const unitLabel = priceSummary(p, qty);
      const quantityControls = p.soldOut
        ? `<p class="cart-sold-out">Agotado por ahora · quítalo para continuar</p>`
        : `<div class="quantity"><button data-change="${escapeAttr(id)}" data-delta="-1" aria-label="Restar">−</button><span>${qty}</span><button data-change="${escapeAttr(id)}" data-delta="1" aria-label="Sumar">+</button></div>`;
      return `<div class="cart-line${p.soldOut ? " is-unavailable" : ""}"><img class="cart-thumb" src="${escapeAttr(p.image)}" alt=""><div><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(unitLabel)}${lineTotal}</p>${quantityControls}</div><button class="remove" data-remove="${escapeAttr(id)}" aria-label="Quitar ${escapeAttr(p.name)}">×</button></div>`;
    }).join("") : `<div class="empty-state"><strong>Tu carrito está vacío</strong>Agrega tus favoritos del catálogo.</div>`;
    document.querySelectorAll("[data-change]").forEach(b => b.addEventListener("click", () => change(b.dataset.change, Number(b.dataset.delta))));
    document.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", () => remove(b.dataset.remove)));
    const allPriced = items.every(x => priceFor(x.product, x.qty) !== null);
    const hasSoldOut = items.some(x => x.product.soldOut);
    const total = items.reduce((n, x) => { const unit = priceFor(x.product, x.qty); return n + (unit === null ? 0 : unit * x.qty); }, 0);
    document.querySelector("#cart-total").textContent = hasSoldOut ? `${money(total)} · revisar` : allPriced ? money(total) : `${money(total)} + confirmar`;
    document.querySelector("#checkout").disabled = !items.length || hasSoldOut;
    document.querySelector("#checkout-hint").textContent = hasSoldOut ? "Quita los productos agotados para continuar." : "";
  }
  function openCart() { document.querySelector("#cart-drawer").classList.add("open"); document.querySelector("#cart-drawer").setAttribute("aria-hidden", "false"); document.querySelector("#overlay").hidden = false; document.body.style.overflow = "hidden"; }
  function closeCart() { document.querySelector("#cart-drawer").classList.remove("open"); document.querySelector("#cart-drawer").setAttribute("aria-hidden", "true"); document.querySelector("#overlay").hidden = true; document.body.style.overflow = ""; }
  function checkout() {
    if (cart.some(item => PRODUCTS.find(p => p.id === item.id)?.soldOut)) return;
    const pricedItems = [];
    const rows = cart.map(x => {
      const p = PRODUCTS.find(y => y.id === x.id);
      if (!p) return null;
      const unit = priceFor(p, x.qty);
      if (unit === null) return `• ${x.qty} × ${p.name} — ${priceSummary(p, x.qty) || "precio por confirmar"}`;
      const lineTotal = unit * x.qty;
      pricedItems.push(lineTotal);
      return `• ${x.qty} × ${p.name} — ${money(unit)} c/u = ${money(lineTotal)}`;
    }).filter(Boolean);
    if (!rows.length) return;
    const total = pricedItems.reduce((sum, value) => sum + value, 0);
    const hasUnpriced = cart.some(item => {
      const p = PRODUCTS.find(product => product.id === item.id);
      return p && priceFor(p, item.qty) === null;
    });
    const totalText = hasUnpriced
      ? `Total por confirmar (productos con precio: ${money(total)})`
      : `Total: ${money(total)}`;
    const msg = `Hola, Caramelin. Quisiera pedir:\n\n${rows.join("\n")}\n\n${totalText}\n\n¡Gracias!`;
    openWhatsAppChoice(msg);
  }
  function openWhatsAppChoice(message) {
    pendingWhatsAppMessage = message;
    if (!whatsappChoice.open) whatsappChoice.showModal();
  }
  function sendToWhatsApp(number) {
    const url = `https://wa.me/${number}?text=${encodeURIComponent(pendingWhatsAppMessage)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    whatsappChoice.close();
  }
  function showToast(text) { const el = document.querySelector("#toast"); el.textContent = text; el.classList.add("show"); setTimeout(() => el.classList.remove("show"), 1800); }
  search.addEventListener("input", renderProducts);
  document.querySelector("#open-cart").addEventListener("click", openCart);
  document.querySelector("#close-cart").addEventListener("click", closeCart);
  document.querySelector("#overlay").addEventListener("click", closeCart);
  document.querySelector("#checkout").addEventListener("click", checkout);
  document.querySelector("#close-whatsapp-choice").addEventListener("click", () => whatsappChoice.close());
  whatsappChoice.querySelectorAll("[data-whatsapp-number]").forEach(button => button.addEventListener("click", () => sendToWhatsApp(button.dataset.whatsappNumber)));
  document.querySelectorAll("[data-whatsapp-contact]").forEach(link => link.addEventListener("click", event => {
    event.preventDefault();
    openWhatsAppChoice("Hola, Caramelin. Quisiera hacer una consulta.");
  }));
  whatsappChoice.addEventListener("click", event => { if (event.target === whatsappChoice) whatsappChoice.close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeCart(); });
  renderCategoryFilters(); renderProducts(); renderCart(); scheduleNoveltyExpiry();
}

initializeStore();
