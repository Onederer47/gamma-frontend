const API_URL = "https://gamma-backend-03wp.onrender.com/products";
const DEFAULT_IMAGE = "https://dummyimage.com/300x300/eeeeee/eeeeee";

const content = document.getElementById("app-content");
const navButtons = document.querySelectorAll(".bottom-nav button");
const imageModal = document.querySelector(".image-modal");
const modalImage = document.getElementById("modalImage");
const searchInput = document.querySelector(".search-input");
const favoritesHeaderButton = document.querySelector(".favorites-btn");

let favorites = [];
let cart = JSON.parse(localStorage.getItem("cart")) || [];
let currentCategory = null;
let currentProducts = [];
let currentProduct = null;
let lastPage = "home";
let searchQuery = "";
let allProducts = [];
let productsRequest = null;

loadFavorites();

function normalizeProductsResponse(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  return [];
}

function loadFavorites() {
  try {
    const storedFavorites = JSON.parse(localStorage.getItem("favorites"));
    favorites = Array.isArray(storedFavorites) ? storedFavorites : [];
  } catch {
    favorites = [];
  }

  return favorites;
}

function isFavorite(id) {
  return favorites.some(favId => String(favId) === String(id));
}

function syncFavoriteButtons(productId = null) {
  const buttons = document.querySelectorAll(".favorite-btn[data-id]");

  buttons.forEach(button => {
    if (productId !== null && String(button.dataset.id) !== String(productId)) {
      return;
    }

    const active = isFavorite(button.dataset.id);
    const heart = button.querySelector(".heart");

    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));

    if (heart) {
      heart.textContent = active ? "♥" : "♡";
    }
  });
}

function toggleFavorite(id) {
  loadFavorites();

  if (isFavorite(id)) {
    favorites = favorites.filter(favId => String(favId) !== String(id));
  } else {
    favorites.push(id);
  }

  localStorage.setItem("favorites", JSON.stringify(favorites));
  syncFavoriteButtons(id);
  updateFavoritesBadge();

  const activeBtn = document.querySelector(".bottom-nav .active");
  if (activeBtn?.dataset.page === "favorites") {
    renderFavorites();
  }
}

function openImageModal(src, alt = "") {
  if (!imageModal || !modalImage || !src) return;

  modalImage.src = src;
  modalImage.alt = alt;
  imageModal.style.display = "flex";
}

function closeImageModal() {
  if (!imageModal || !modalImage) return;

  imageModal.style.display = "none";
  modalImage.src = "";
  modalImage.alt = "";
}

function getSelectedProductQty() {
  const qtyValue = document.getElementById("qtyValue");
  const parsedValue = Number.parseInt(qtyValue?.textContent || "1", 10);
  return Number.isNaN(parsedValue) || parsedValue < 1 ? 1 : parsedValue;
}

function flyToCart(imgElement) {
  const cartTarget = document.querySelector(".cart-badge") ||
    document.querySelector('.bottom-nav [data-page="cart"] .nav-icon-wrapper');

  if (!imgElement || !cartTarget) return;

  const sourceRect = imgElement.getBoundingClientRect();
  const targetRect = cartTarget.getBoundingClientRect();
  const flyImage = imgElement.cloneNode(true);

  flyImage.style.position = "fixed";
  flyImage.style.left = `${sourceRect.left}px`;
  flyImage.style.top = `${sourceRect.top}px`;
  flyImage.style.width = `${sourceRect.width}px`;
  flyImage.style.height = `${sourceRect.height}px`;
  flyImage.style.objectFit = "cover";
  flyImage.style.borderRadius = "16px";
  flyImage.style.pointerEvents = "none";
  flyImage.style.zIndex = "999";
  flyImage.style.transition = "transform 600ms ease, opacity 600ms ease";
  flyImage.style.transformOrigin = "center center";

  document.body.appendChild(flyImage);

  const translateX = (targetRect.left + targetRect.width / 2) - (sourceRect.left + sourceRect.width / 2);
  const translateY = (targetRect.top + targetRect.height / 2) - (sourceRect.top + sourceRect.height / 2);

  requestAnimationFrame(() => {
    flyImage.style.transform = `translate(${translateX}px, ${translateY}px) scale(0.2)`;
    flyImage.style.opacity = "0.4";
  });

  setTimeout(() => {
    flyImage.remove();
  }, 600);
}

function createButtonRipple(button, clientX, clientY) {
  if (!button) return;

  const rect = button.getBoundingClientRect();
  const ripple = document.createElement("span");
  const size = Math.max(rect.width, rect.height) * 2;

  ripple.className = "button-ripple";
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${clientX - rect.left}px`;
  ripple.style.top = `${clientY - rect.top}px`;

  button.appendChild(ripple);

  setTimeout(() => {
    ripple.remove();
  }, 600);
}

function filterProductsBySearch(products) {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (!normalizedQuery) return products;

  return products.filter(product =>
    String(product.title || "").toLowerCase().includes(normalizedQuery)
  );
}

function filterProducts(query) {
  const normalizedQuery = String(query || "").toLowerCase();
  if (!normalizedQuery) return allProducts;

  return allProducts.filter(product =>
    String(product.title || "").toLowerCase().includes(normalizedQuery)
  );
}

function getProductById(id) {
  return allProducts.find(product => String(product.id) === String(id)) ||
    (currentProduct && String(currentProduct.id) === String(id) ? currentProduct : null) ||
    null;
}

function renderProductFavoriteButton(productId, isActive = false) {
  return `
    <button
      class="favorite-btn ${isActive ? "active" : ""}"
      type="button"
      data-action="toggle-favorite"
      data-id="${productId}"
      aria-label="Добавить в избранное"
      aria-pressed="${isActive ? "true" : "false"}"
    >
      <span class="heart">${isActive ? "♥" : "♡"}</span>
    </button>
  `;
}

function getProductImage(product) {
  return product.image ? product.image : DEFAULT_IMAGE;
}

function renderImageTag(src, alt = "") {
  return `<img src="${src}" alt="${alt}" onerror="this.onerror=null;this.src='${DEFAULT_IMAGE}';" />`;
}

function setupImageLoading(root = document) {
  const imageWrappers = root.querySelectorAll(".product-img, .cart-img, .product-image-wrapper");

  imageWrappers.forEach(wrapper => {
    const image = wrapper.querySelector("img");
    if (!image) return;

    wrapper.classList.add("image-loading");

    const finishLoading = () => {
      wrapper.classList.remove("image-loading");
    };

    if (image.complete && image.naturalWidth > 0) {
      requestAnimationFrame(finishLoading);
      return;
    }

    image.addEventListener("load", finishLoading, { once: true });
  });
}

function renderProductCard(product, options = {}) {
  const favoriteActive = options.favoriteActive ?? isFavorite(product.id);
  const image = getProductImage(product);

  return `
    <div class="product-card" data-product-id="${product.id}">
      <div class="product-img image-wrapper">
        ${renderProductFavoriteButton(product.id, favoriteActive)}
        ${renderImageTag(image, product.title || "")}
      </div>

      <div class="product-title">${product.title}</div>
      <div class="product-price">${product.price} сум</div>

      <button class="add-to-cart" data-action="add-to-cart" data-id="${product.id}">
        <span>В корзину</span>
      </button>
    </div>
  `;
}

function renderProducts(products, options = {}) {
  return products.map(product => renderProductCard(product, options)).join("");
}

function addFavoriteListeners(root = document) {
  if (!root) return;
  syncFavoriteButtons();
}

function renderHomeSkeleton() {
  content.innerHTML = `
    <section class="banners page">
      <div class="banners-track">
        <div class="banner skeleton-banner"></div>
        <div class="banner skeleton-banner"></div>
      </div>
    </section>

    <section class="recommended page">
      <h3>Рекомендуем</h3>
      <div class="products">
        ${Array(4).fill(0).map(() => `
          <div class="product-card skeleton">
            <div class="product-img"></div>
            <div class="skeleton-line"></div>
            <div class="skeleton-line short"></div>
          </div>
        `).join("")}
      </div>
    </section>
  `;

  addFavoriteListeners(content);
  setupImageLoading(content);
}

async function renderHome() {
  renderHomeSkeleton();
  const products = await loadProducts();
  const filteredProducts = filterProductsBySearch(products);
  currentProducts = filteredProducts;

  content.innerHTML = `
    <section class="banners page">
      <div class="banners-track">
        <div class="banner banner-red">
          <div class="banner-text">
            <strong>До -40%</strong>
            <span>Неделя техники</span>
          </div>
        </div>

        <div class="banner banner-green">
          <div class="banner-text">
            <strong>Гарантия цен</strong>
            <span>Лучшие предложения</span>
          </div>
        </div>

        <div class="banner banner-yellow">
          <div class="banner-text">
            <strong>Новинки</strong>
            <span>Каждый день</span>
          </div>
        </div>
      </div>
    </section>

    <section class="recommended page">
      <h3>Рекомендуем</h3>

      <div class="products">
        ${filteredProducts.length === 0
      ? "<p>Ничего не найдено</p>"
      : renderProducts(filteredProducts)}
      </div>
    </section>
  `;

  addFavoriteListeners(content);
  setupImageLoading(content);
}

function updateFavoritesBadge() {
  const badge = document.querySelector(".favorites-badge");
  if (!badge) return;

  badge.textContent = favorites.length;
  badge.style.display = favorites.length > 0 ? "block" : "none";
}

async function renderFavorites() {
  loadFavorites();
  const products = await loadProducts();
  const favoriteProducts = favorites
    .map(id => products.find(product => String(product.id) === String(id)))
    .filter(Boolean);
  const filteredFavoriteProducts = filterProductsBySearch(favoriteProducts);
  currentProducts = filteredFavoriteProducts;

  if (filteredFavoriteProducts.length === 0) {
    content.innerHTML = `
      <div class="page favorites-page">
        <h3>Избранные</h3>
        <p>Пока нет избранных товаров</p>
      </div>
    `;
    return;
  }

  content.innerHTML = `
    <div class="page favorites-page">
      <h3>Избранные</h3>

      <div class="products">
        ${renderProducts(filteredFavoriteProducts, { favoriteActive: true })}
      </div>
    </div>
  `;

  addFavoriteListeners(content);
  setupImageLoading(content);
}

function renderCategories() {
  content.innerHTML = `
    <section class="categories page">
      <h3>Категории</h3>

      <div class="category-item" data-category="Канцтовары">
        <div class="cat-left">
          <span class="cat-icon red">✏️</span>
          <span class="cat-title">Канцтовары</span>
        </div>
        <span class="cat-arrow">→</span>
      </div>

      <div class="category-item" data-category="Развивающие игрушки">
        <div class="cat-left">
          <span class="cat-icon green">🧩</span>
          <span class="cat-title">Развивающие игрушки</span>
        </div>
        <span class="cat-arrow">→</span>
      </div>

      <div class="category-item" data-category="Декор">
        <div class="cat-left">
          <span class="cat-icon yellow">🛋</span>
          <span class="cat-title">Декор</span>
        </div>
        <span class="cat-arrow">→</span>
      </div>

      <div class="category-item" data-category="Искусственные цветы">
        <div class="cat-left">
          <span class="cat-icon orange">🌷</span>
          <span class="cat-title">Искусственные цветы</span>
        </div>
        <span class="cat-arrow">→</span>
      </div>
    </section>
  `;
}

function renderCart() {
  const storedCart = JSON.parse(localStorage.getItem("cart")) || [];

  if (storedCart.length === 0) {
    content.innerHTML = `
      <div class="page cart-page">
        <div class="cart-header">
          <h3>Корзина</h3>
        </div>

        <div class="cart-empty">
          <div class="cart-empty-icon">🛒</div>
          <h4>Корзина пуста</h4>
          <p>Добавьте товары из каталога</p>
        </div>

        <button class="cart-back-btn" data-page="home">
          Перейти к покупкам
        </button>
      </div>
    `;
    return;
  }

  const total = storedCart.reduce((sum, item) => sum + item.price * item.qty, 0);

  content.innerHTML = `
    <div class="page cart-page">
      <div class="cart-header">
        <h3>Корзина</h3>
      </div>

      <div class="cart-items">
        ${storedCart.map(item => `
          <div class="cart-item">
            <div class="cart-left">
              <div class="cart-img">
                ${renderImageTag(item.image || DEFAULT_IMAGE, item.title || "")}
              </div>
            </div>

            <div class="cart-right">
              <div class="cart-title">${item.title}</div>
              <div class="cart-price">${item.price} сум</div>

              <div class="cart-controls">
                <button class="qty-btn" data-action="minus" data-id="${item.id}">−</button>
                <span class="qty">${item.qty || 1}</span>
                <button class="qty-btn" data-action="plus" data-id="${item.id}">+</button>

                <button class="delete-btn" data-action="delete" data-id="${item.id}">
                  Удалить
                </button>
              </div>
            </div>
          </div>
        `).join("")}
      </div>

      <div class="cart-summary">
        <div class="cart-total">
          Итого: <span>${total} сум</span>
        </div>
        <button class="fixed-bottom-btn" data-action="checkout">
          <span>Оформить заказ</span>
        </button>
      </div>
    </div>
  `;

  setupImageLoading(content);
}

function renderProfile() {
  const savedName = localStorage.getItem("user_name") || "";
  const savedPhone = localStorage.getItem("user_phone") || "";
  const isSaved = savedName && savedPhone;

  content.innerHTML = `
    <div class="page profile-page">
      <div class="profile-header">
        <h3>Профиль</h3>
      </div>

      <div class="profile-form">
        <input
          type="text"
          id="profile-name"
          placeholder="Ваше имя"
          value="${savedName}"
        />

        <input
          type="tel"
          id="profile-phone"
          placeholder="Телефон"
          value="${savedPhone}"
        />

        <button
          class="save-profile-btn ${isSaved ? "edit-mode" : ""}"
          data-action="save-profile"
        >
          ${isSaved ? "Изменить" : "Сохранить"}
        </button>
      </div>

      <div class="profile-favorites">
        <h4>Избранные</h4>

        ${favorites.length === 0
      ? "<p>Пока нет избранных товаров</p>"
      : favorites.map(fid => {
        const product = currentProducts.find(item => String(item.id) === String(fid));
        if (!product) return "";
        return `<div class="fav-item">${product.title}</div>`;
      }).join("")}
      </div>
    </div>
  `;
}

function renderProductPage() {
  loadFavorites();
  const product = currentProduct;
  const related = allProducts
    .filter(item => item.category === currentProduct.category && item.id !== currentProduct.id)
    .slice(0, 4);

  content.innerHTML = `
    <div class="page product-page">
      <div class="product-header">
        <button class="back-btn">←</button>
        <h3>Товар</h3>
      </div>

      <div class="product-content">
        <div class="product-image-wrapper image-wrapper">
          ${renderProductFavoriteButton(product.id, isFavorite(product.id))}
          <img
            src="${getProductImage(product)}"
            alt="${product.title}"
            class="product-image"
            onerror="this.onerror=null;this.src='${DEFAULT_IMAGE}';"
          />
        </div>

        <div class="product-info">
          <h2 class="product-title">${product.title}</h2>
          <p class="product-price">${product.price} сум</p>
          <p class="product-desc">
            Отличный товар для ежедневного использования.
            Высокое качество и доступная цена.
          </p>
        </div>

        <button class="add-to-cart big bottom-action-btn">
          <span>В корзину</span>
        </button>

        <section class="related">
          <h3>Похожие товары</h3>

          <div class="products">
            ${related.map(item => renderProductCard(item)).join("")}
          </div>
        </section>
      </div>
    </div>
  `;

  const addToCartButton = content.querySelector(".product-page .add-to-cart.big");
  if (addToCartButton) {
    addToCartButton.insertAdjacentHTML(
      "beforebegin",
      `
        <div class="qty">
          <button id="minus" type="button">-</button>
          <span id="qtyValue">1</span>
          <button id="plus" type="button">+</button>
        </div>
      `
    );
    addToCartButton.dataset.action = "add-to-cart";
    addToCartButton.dataset.id = String(product.id);
  }

  syncFavoriteButtons(product.id);
  addFavoriteListeners(content);
  setupImageLoading(content);
}

async function loadProducts() {
  if (allProducts.length > 0) return allProducts;
  if (productsRequest) return productsRequest;

  productsRequest = (async () => {
    try {
      const res = await fetch(API_URL, {
        headers: {
          Accept: "application/json"
        }
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.toLowerCase().includes("application/json")) {
        console.warn("Unexpected Content-Type:", contentType);
      }

      const data = await res.json();
      allProducts = normalizeProductsResponse(data).map(product => ({
        ...product,
        image: product.image || DEFAULT_IMAGE
      }));

      return allProducts;
    } catch (error) {
      console.error("Failed to load products:", error);
      return [];
    } finally {
      productsRequest = null;
    }
  })();

  return productsRequest;
}

async function loadProductsByCategory(category) {
  const products = await loadProducts();
  return products.filter(product => product.category === category);
}

async function renderCategoryProducts() {
  content.innerHTML = `
    <div class="products">
      ${Array(4).fill(0).map(() => `
        <div class="product-card skeleton">
          <div class="product-img"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line short"></div>
        </div>
      `).join("")}
    </div>
  `;

  const categoryProducts = await loadProductsByCategory(currentCategory);
  currentProducts = filterProductsBySearch(categoryProducts);

  content.innerHTML = `
    <div class="page category-products">
      <div class="category-header">
        <button class="back-btn">←</button>
        <h3>${currentCategory}</h3>
      </div>

      <div class="products">
        ${currentProducts.length === 0
      ? "<p>Товаров пока нет</p>"
      : renderProducts(currentProducts)}
      </div>
    </div>
  `;

  addFavoriteListeners(content);
  setupImageLoading(content);
}

function render(page) {
  const currentActiveBtn = document.querySelector(".bottom-nav .active");
  if (currentActiveBtn?.dataset.page) {
    lastPage = currentActiveBtn.dataset.page;
  }

  navButtons.forEach(btn => btn.classList.remove("active"));

  if (favoritesHeaderButton) {
    favoritesHeaderButton.classList.toggle("active", page === "favorites");
  }

  if (page === "favorites") renderFavorites();

  const activeBtn = document.querySelector(`[data-page="${page}"]`);
  if (activeBtn) activeBtn.classList.add("active");

  if (page === "home") renderHome();
  if (page === "categories") renderCategories();
  if (page === "profile") renderProfile();
  if (page === "cart") renderCart();
}

function checkoutOrder() {
  const storedCart = JSON.parse(localStorage.getItem("cart")) || [];
  if (!storedCart.length) return;

  const name = localStorage.getItem("user_name");
  const phone = localStorage.getItem("user_phone");

  if (!name || !phone) {
    alert("Сначала заполните профиль");
    render("profile");
    return;
  }

  let message = "Заказ:\n\n";

  storedCart.forEach(item => {
    message += `${item.title}\n`;
    message += `Количество: ${item.qty}\n`;
    message += `Цена: ${item.price * item.qty} сум\n\n`;
  });

  const total = storedCart.reduce((sum, item) => sum + item.price * item.qty, 0);

  message += `Имя: ${name}\n`;
  message += `Телефон: ${phone}\n\n`;
  message += `Итого: ${total} сум`;

  const telegramUsername = "saylovbekov";
  const url = `https://t.me/${telegramUsername}?text=${encodeURIComponent(message)}`;

  window.location.href = url;

  cart = [];
  localStorage.removeItem("cart");
  updateCartBadge();

  const popup = document.getElementById("orderPopup");
  if (popup) {
    popup.classList.add("show");

    setTimeout(() => {
      popup.classList.remove("show");
    }, 2000);
  }

  const activeBtn = document.querySelector(".bottom-nav .active");
  if (activeBtn?.dataset.page === "cart") {
    renderCart();
  }
}

function updateCartBadge() {
  const badge = document.querySelector(".cart-badge");
  if (!badge) return;

  const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
  badge.textContent = totalQty;
  badge.style.display = totalQty > 0 ? "flex" : "none";
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-action]");
  if (!el) return;

  const action = el.dataset.action;
  const id = el.dataset.id;

  if (action === "checkout") {
    checkoutOrder();
    return;
  }

  if (action === "toggle-favorite") {
    e.stopPropagation();
    toggleFavorite(id);
    el.classList.remove("animate");
    void el.offsetWidth;
    el.classList.add("animate");
    return;
  }

  if (action === "save-profile") {
    const name = document.getElementById("profile-name").value.trim();
    const phone = document.getElementById("profile-phone").value.trim();

    if (!name || !phone) {
      alert("Заполните имя и телефон");
      return;
    }

    localStorage.setItem("user_name", name);
    localStorage.setItem("user_phone", phone);
    alert("Профиль сохранен");
    return;
  }

  if (action === "add-to-cart") {
    const product = getProductById(id);
    const quantity = el.classList.contains("big") ? getSelectedProductQty() : 1;
    const card = el.closest(".product-card");
    const img = card?.querySelector("img") || document.querySelector(".product-page .product-image");

    if (!product) return;

    el.classList.add("pressed");
    setTimeout(() => {
      el.classList.remove("pressed");
    }, 150);

    flyToCart(img);

    const existing = cart.find(item => String(item.id) === String(id));

    if (existing) {
      existing.qty += quantity;
    } else {
      cart.push({
        id: product.id,
        title: product.title,
        price: product.price,
        image: getProductImage(product),
        qty: quantity
      });
    }

    localStorage.setItem("cart", JSON.stringify(cart));
    updateCartBadge();

    el.classList.add("added");
    el.innerHTML = "<span>Добавлено</span>";
    el.disabled = true;

    setTimeout(() => {
      el.classList.remove("added");
      el.innerHTML = "<span>В корзину</span>";
      el.disabled = false;
    }, 800);

    return;
  }

  if (action === "go-home") {
    render("home");
    return;
  }

  if (e.target.classList.contains("cart-back-btn")) {
    render("home");
  }
});

content.addEventListener("click", e => {
  const categoryEl = e.target.closest("[data-category]");
  if (!categoryEl) return;

  currentCategory = categoryEl.dataset.category;
  renderCategoryProducts();
});

content.addEventListener("click", e => {
  if (!e.target.classList.contains("back-btn")) return;

  const isProductPage = Boolean(e.target.closest(".product-page"));
  if (isProductPage) {
    if (lastPage === "categories" && currentCategory) {
      renderCategoryProducts();
    } else {
      render("home");
    }
    return;
  }

  renderCategories();
});

content.addEventListener("click", e => {
  const minusButton = e.target.closest("#minus");
  const plusButton = e.target.closest("#plus");
  if (!minusButton && !plusButton) return;

  const qtyValue = document.getElementById("qtyValue");
  if (!qtyValue) return;

  const currentValue = getSelectedProductQty();
  const nextValue = plusButton ? currentValue + 1 : Math.max(1, currentValue - 1);
  qtyValue.textContent = String(nextValue);
});

content.addEventListener("click", e => {
  if (e.target.closest(".add-to-cart") || e.target.closest(".favorite-btn")) {
    return;
  }

  const productImage = e.target.closest(".product-page .product-image");
  if (productImage) {
    openImageModal(productImage.currentSrc || productImage.src, productImage.alt || "");
    return;
  }

  const card = e.target.closest(".product-card");
  if (!card) return;

  const id = card.dataset.productId;
  if (!id) return;

  currentProduct = getProductById(id);
  if (!currentProduct) return;

  renderProductPage();
});

window.addEventListener("scroll", () => {
  const header = document.querySelector(".header");
  if (!header) return;

  header.classList.toggle("scrolled", window.scrollY > 10);
});

document.addEventListener("click", e => {
  const button = e.target.closest("button");
  if (!button) return;

  createButtonRipple(button, e.clientX, e.clientY);
});

document.addEventListener("click", e => {
  const actionElement = e.target.closest("[data-action]");
  if (!actionElement) return;

  const action = actionElement.dataset.action;
  const id = actionElement.dataset.id;

  if (action === "plus") {
    const item = cart.find(cartItem => String(cartItem.id) === String(id));
    if (item) item.qty++;
  }

  if (action === "minus") {
    const item = cart.find(cartItem => String(cartItem.id) === String(id));
    if (item && item.qty > 1) item.qty--;
  }

  if (action === "delete") {
    cart = cart.filter(item => String(item.id) !== String(id));
  }

  if (["plus", "minus", "delete"].includes(action)) {
    localStorage.setItem("cart", JSON.stringify(cart));
    updateCartBadge();

    const activeBtn = document.querySelector(".bottom-nav .active");
    if (activeBtn?.dataset.page === "cart") {
      renderCart();
    }
  }
});

function renderCart() {
  const storedCart = JSON.parse(localStorage.getItem("cart")) || [];

  if (storedCart.length === 0) {
    content.innerHTML = `
      <div class="page cart-page">
        <div class="cart-header">
          <h3>Корзина</h3>
        </div>

        <div class="cart-empty">
          <div class="cart-empty-icon">🛒</div>
          <h4>Корзина пуста</h4>
          <p>Добавьте товары из каталога</p>
        </div>

        <button class="cart-back-btn" data-page="home">
          Перейти к покупкам
        </button>
      </div>
    `;
    return;
  }

  const total = storedCart.reduce((sum, item) => sum + item.price * item.qty, 0);

  content.innerHTML = `
    <div class="page cart-page">
      <div class="cart-header">
        <h3>Корзина</h3>
      </div>

      <div class="cart-items">
        ${storedCart.map(item => `
          <div class="cart-item">
            <div class="cart-left">
              <div class="cart-img">
                ${renderImageTag(item.image || DEFAULT_IMAGE, item.title || "")}
              </div>
            </div>

            <div class="cart-right">
              <div class="cart-title">${item.title}</div>
              <div class="cart-price">${item.price} сум</div>

              <div class="cart-controls">
                <button class="qty-btn" data-action="minus" data-id="${item.id}">−</button>
                <span class="qty">${item.qty || 1}</span>
                <button class="qty-btn" data-action="plus" data-id="${item.id}">+</button>

                <button class="delete-btn" data-action="delete" data-id="${item.id}">
                  Удалить
                </button>
              </div>
            </div>
          </div>
        `).join("")}
      </div>

      <div class="cart-summary">
        <div class="cart-total">
          Итого: <span>${total} сум</span>
        </div>
        <button class="fixed-bottom-btn" data-action="checkout">
          <span class="btn-price">${total} сум</span>
          <span class="divider"></span>
          <span class="btn-text">Оформить заказ</span>
        </button>
      </div>
    </div>
  `;

  setupImageLoading(content);
}

navButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    render(btn.dataset.page);
  });
});

if (favoritesHeaderButton) {
  favoritesHeaderButton.addEventListener("click", () => {
    render("favorites");
  });
}

if (searchInput) {
  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;

    const activeNavPage = document.querySelector(".bottom-nav .active")?.dataset.page;

    if (favoritesHeaderButton?.classList.contains("active")) {
      renderFavorites();
      return;
    }

    if (activeNavPage === "categories" && currentCategory) {
      renderCategoryProducts();
      return;
    }

    filterProducts(searchQuery);
    renderHome();
  });
}

if (imageModal) {
  imageModal.addEventListener("click", () => {
    closeImageModal();
  });
}

loadProducts().catch(error => {
  console.error("Failed to initialize products:", error);
});

render("home");
updateCartBadge();
updateFavoritesBadge();
