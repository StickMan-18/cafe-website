/* ==========================================================
   BẾP NHÀ HẺM — script.js
   Viết lại toàn bộ: menu, giỏ hàng, popup, gallery, điều hướng.
   Không cần thư viện ngoài.
   ========================================================== */
(() => {
  'use strict';

  // Chạy sau khi HTML đã sẵn sàng, kể cả khi file được tải defer.
  const init = () => {
    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
    const money = value => new Intl.NumberFormat('vi-VN').format(Number(value) || 0) + 'đ';
    const state = {
      cart: [],
      activeProduct: null,
      quantity: 1,
      gallery: [],
      galleryIndex: 0,
      toastTimer: null
    };

    const el = {
      loader: $('#siteLoader'), header: $('.site-header'), progress: $('#scrollProgress'),
      backTop: $('#backToTop'), nav: $('#mainNav'), navToggle: $('#mobileMenuToggle'),
      menu: $('#menuCarousel'), cartDrawer: $('#cartDrawer'), cartBackdrop: $('#cartBackdrop'),
      cartItems: $('#cartItems'), cartCount: $('#cartCount'), floatingCount: $('#floatingCartCount'),
      drawerCount: $('#drawerCartCount'), subtotal: $('#cartSubtotal'), toast: $('#toast'),
      lightbox: $('#lightbox'), lightboxImage: $('#lightboxImage'), lightboxCounter: $('#lightboxCounter')
    };

    // ---------- Thông báo nhỏ ----------
    function toast(message) {
      if (!el.toast) {
        // Không để thiếu vùng toast làm hỏng thao tác giỏ hàng.
        console.info('[Bếp Nhà Hẻm]', message);
        return;
      }
      el.toast.textContent = message;
      el.toast.classList.add('show');
      window.clearTimeout(state.toastTimer);
      state.toastTimer = window.setTimeout(() => el.toast.classList.remove('show'), 2600);
    }

    // ---------- Tiện ích an toàn ----------
    function escapeHTML(value) {
      return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[char]);
    }

    function getProduct(card) {
      if (!card) return null;
      const name = (card.dataset.name || $('h3', card)?.textContent || 'Món tại Bếp Nhà Hẻm').trim();
      const rawPrice = card.dataset.price || ($('.menu-card-bottom strong', card)?.textContent || '').replace(/[^\d]/g, '');
      const price = Number(String(rawPrice).replace(/[^\d.-]/g, ''));
      const id = card.dataset.id || name.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-') || `item-${Date.now()}`;
      const image = card.dataset.image || $('img', card)?.getAttribute('src') || '';
      return { id, name, price, image, description: card.dataset.description || $('p', card)?.textContent?.trim() || '' };
    }

    // ---------- Giỏ hàng ----------
    function updateCartBadge() {
      const count = state.cart.reduce((sum, item) => sum + item.quantity, 0);
      if (el.cartCount) el.cartCount.textContent = String(count);
      if (el.floatingCount) el.floatingCount.textContent = String(count);
      if (el.drawerCount) el.drawerCount.textContent = `(${count})`;
      if (el.subtotal) {
        const total = state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
        el.subtotal.textContent = money(total);
      }
      // Đồng bộ thuộc tính trợ năng nếu có.
      $('#openCartBtn')?.setAttribute('aria-label', `Mở giỏ hàng, ${count} món`);
    }

    function renderCart() {
      updateCartBadge();
      if (!el.cartItems) return;

      if (state.cart.length === 0) {
        el.cartItems.innerHTML = `
          <div class="empty-cart">
            <span>🛍</span><h3>Giỏ hàng đang trống</h3>
            <p>Chọn vài món ngon để bắt đầu nhé!</p>
            <button class="button button-quiet" id="continueShopping" type="button">Khám phá thực đơn</button>
          </div>`;
        return;
      }

      el.cartItems.innerHTML = state.cart.map(item => `
        <div class="cart-line" data-cart-id="${escapeHTML(item.id)}">
          <img src="${escapeHTML(item.image)}" alt="${escapeHTML(item.name)}" ${item.image ? '' : 'hidden'}>
          <div class="cart-line-info">
            <h4>${escapeHTML(item.name)}</h4>
            <strong>${money(item.price)}</strong>
            <div class="cart-line-quantity">
              <button type="button" data-cart-action="minus" aria-label="Giảm ${escapeHTML(item.name)}">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-cart-action="plus" aria-label="Tăng ${escapeHTML(item.name)}">+</button>
            </div>
          </div>
          <button class="remove-item" type="button" data-cart-action="remove" aria-label="Xóa ${escapeHTML(item.name)}">×</button>
        </div>`).join('');
    }

    function addProduct(product, quantity = 1) {
      if (!product || !product.id || !product.name || !Number.isFinite(product.price) || product.price < 0) {
        toast('Món này chưa có đủ thông tin hoặc giá chưa hợp lệ.');
        console.error('Không thể thêm sản phẩm:', product);
        return false;
      }
      const amount = Math.max(1, Math.min(30, Number(quantity) || 1));
      const existing = state.cart.find(item => item.id === product.id);
      if (existing) existing.quantity = Math.min(99, existing.quantity + amount);
      else state.cart.push({ ...product, quantity: amount });
      renderCart();
      return true;
    }

    function changeQuantity(id, difference) {
      const item = state.cart.find(product => product.id === id);
      if (!item) return;
      item.quantity += difference;
      if (item.quantity <= 0) state.cart = state.cart.filter(product => product.id !== id);
      item.quantity = Math.min(99, item.quantity);
      renderCart();
    }

    function removeProduct(id) {
      state.cart = state.cart.filter(item => item.id !== id);
      renderCart();
      toast('Đã xóa món khỏi giỏ hàng.');
    }

    // ---------- Drawer giỏ hàng ----------
    function openCart() {
      if (!el.cartDrawer) {
        toast('Không tìm thấy khung giỏ hàng trong HTML.');
        return;
      }
      el.cartDrawer.classList.add('open');
      el.cartBackdrop?.classList.add('open');
      el.cartDrawer.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');
    }

    function closeCart() {
      el.cartDrawer?.classList.remove('open');
      el.cartBackdrop?.classList.remove('open');
      el.cartDrawer?.setAttribute('aria-hidden', 'true');
      if (!$('.modal-overlay.open') && !el.lightbox?.classList.contains('open')) document.body.classList.remove('modal-open');
    }

    // ---------- Modal sản phẩm / đặt hàng ----------
    function openModal(id) {
      const modal = document.getElementById(id);
      if (!modal) {
        toast('Không tìm thấy cửa sổ cần mở.');
        return;
      }
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');
    }

    function closeModal(id) {
      const modal = document.getElementById(id);
      if (!modal) return;
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      if (!$('.modal-overlay.open') && !el.cartDrawer?.classList.contains('open') && !el.lightbox?.classList.contains('open')) {
        document.body.classList.remove('modal-open');
      }
    }

    function openProduct(card) {
      const product = getProduct(card);
      if (!product || !Number.isFinite(product.price)) {
        toast('Thông tin món chưa đầy đủ.');
        return;
      }
      state.activeProduct = product;
      state.quantity = 1;
      const image = $('#modalProductImage');
      if (image) { image.src = product.image; image.alt = product.name; }
      if ($('#productModalTitle')) $('#productModalTitle').textContent = product.name;
      if ($('#modalProductDescription')) $('#modalProductDescription').textContent = product.description;
      if ($('#modalProductPrice')) $('#modalProductPrice').textContent = money(product.price);
      if ($('#quantityValue')) $('#quantityValue').textContent = '1';
      openModal('productModal');
    }

    // ---------- Bộ lọc và cuộn menu ----------
    $$('.menu-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const category = tab.dataset.category || 'all';
        $$('.menu-tab').forEach(item => {
          const active = item === tab;
          item.classList.toggle('active', active);
          item.setAttribute('aria-selected', String(active));
        });
        $$('.menu-card', el.menu || document).forEach(card => {
          card.classList.toggle('is-filtered-out', category !== 'all' && card.dataset.category !== category);
        });
        el.menu?.scrollTo({ left: 0, behavior: 'smooth' });
      });
    });

    function scrollMenu(direction) {
      if (!el.menu) return;
      const card = $('.menu-card:not(.is-filtered-out)', el.menu);
      const distance = card ? card.getBoundingClientRect().width + 20 : 280;
      el.menu.scrollBy({ left: direction * distance, behavior: 'smooth' });
    }
    $('#menuPrev')?.addEventListener('click', () => scrollMenu(-1));
    $('#menuNext')?.addEventListener('click', () => scrollMenu(1));

    // ---------- BẮT SỰ KIỆN MENU TẠI DOCUMENT ----------
    // Dùng delegation ở document để không phụ thuộc vị trí hoặc việc render lại thẻ món.
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : event.target?.parentElement;
      if (!target) return;

      const addButton = target.closest('.add-to-cart');
      if (addButton) {
        event.preventDefault();
        event.stopPropagation();
        const card = addButton.closest('.menu-card');
        const product = getProduct(card);
        const success = addProduct(product, 1);
        if (success) {
          addButton.classList.add('just-added');
          window.setTimeout(() => addButton.classList.remove('just-added'), 500);
          toast(`Đã thêm ${product.name} vào giỏ hàng!`);
        }
        return;
      }

      const quickView = target.closest('.quick-view');
      if (quickView) {
        event.preventDefault();
        const card = quickView.closest('.menu-card');
        if (card) openProduct(card);
        return;
      }

      if (target.closest('#modalAddToCart')) {
        event.preventDefault();
        if (state.activeProduct && addProduct(state.activeProduct, state.quantity)) {
          const name = state.activeProduct.name;
          closeModal('productModal');
          toast(`Đã thêm ${state.quantity} × ${name} vào giỏ!`);
        }
        return;
      }

      const cartAction = target.closest('[data-cart-action]');
      if (cartAction) {
        event.preventDefault();
        const row = cartAction.closest('[data-cart-id]');
        const id = row?.dataset.cartId;
        if (!id) return;
        if (cartAction.dataset.cartAction === 'minus') changeQuantity(id, -1);
        if (cartAction.dataset.cartAction === 'plus') changeQuantity(id, 1);
        if (cartAction.dataset.cartAction === 'remove') removeProduct(id);
        return;
      }

      if (target.closest('#continueShopping')) {
        closeCart();
        $('#menu')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }, true);

    // Nút số lượng trong modal chi tiết.
    $('#quantityMinus')?.addEventListener('click', () => {
      state.quantity = Math.max(1, state.quantity - 1);
      if ($('#quantityValue')) $('#quantityValue').textContent = String(state.quantity);
    });
    $('#quantityPlus')?.addEventListener('click', () => {
      state.quantity = Math.min(30, state.quantity + 1);
      if ($('#quantityValue')) $('#quantityValue').textContent = String(state.quantity);
    });

    // Nút mở/đóng giỏ hàng.
    $('#openCartBtn')?.addEventListener('click', openCart);
    $('#floatingCart')?.addEventListener('click', openCart);
    $('#closeCartBtn')?.addEventListener('click', closeCart);
    el.cartBackdrop?.addEventListener('click', closeCart);

    // ---------- Thanh toán demo ----------
    $('#checkoutBtn')?.addEventListener('click', () => {
      if (!state.cart.length) { toast('Giỏ hàng của bạn chưa có món nào.'); return; }
      closeCart();
      openModal('checkoutModal');
    });

    $('#checkoutForm')?.addEventListener('submit', event => {
      event.preventDefault();
      if (!state.cart.length) return;
      const formData = new FormData(event.currentTarget);
      const customerName = String(formData.get('name') || '').trim();
      const customerPhone = String(formData.get('phone') || '').trim();
      const customerNote = String(formData.get('note') || '').trim();
      if (!customerName || !customerPhone) { toast('Vui lòng nhập tên và số điện thoại.'); return; }

      const total = state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const lines = state.cart.map(item => `${escapeHTML(item.name)} × ${item.quantity}`).join('<br>');
      const summary = $('#successOrderSummary');
      if (summary) summary.innerHTML = `
        <strong>Khách hàng:</strong> ${escapeHTML(customerName)}<br>
        <strong>Liên hệ:</strong> ${escapeHTML(customerPhone)}<br>
        ${customerNote ? `<strong>Ghi chú:</strong> ${escapeHTML(customerNote)}<br>` : ''}
        <strong>Món đã chọn:</strong><br>${lines}<br>
        <strong>Tổng tạm tính:</strong> ${money(total)}`;
      closeModal('checkoutModal');
      openModal('successModal');
      state.cart = [];
      renderCart();
      event.currentTarget.reset();
    });

    // ---------- Đóng modal ----------
    $$('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
    $$('.modal-overlay').forEach(overlay => overlay.addEventListener('click', event => {
      if (event.target === overlay) closeModal(overlay.id);
    }));

    // ---------- Gallery / lightbox ----------
    state.gallery = $$('.gallery-item').map(button => ({
      src: button.dataset.full || $('img', button)?.src || '',
      alt: $('img', button)?.alt || 'Ảnh tại Bếp Nhà Hẻm'
    })).filter(item => item.src);

    function showGalleryImage(index) {
      if (!state.gallery.length || !el.lightboxImage) return;
      state.galleryIndex = (index + state.gallery.length) % state.gallery.length;
      const item = state.gallery[state.galleryIndex];
      el.lightboxImage.src = item.src;
      el.lightboxImage.alt = item.alt;
      if (el.lightboxCounter) el.lightboxCounter.textContent = `${String(state.galleryIndex + 1).padStart(2, '0')} / ${String(state.gallery.length).padStart(2, '0')}`;
    }
    function openLightbox(index) {
      showGalleryImage(index);
      el.lightbox?.classList.add('open');
      el.lightbox?.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');
    }
    function closeLightbox() {
      el.lightbox?.classList.remove('open');
      el.lightbox?.setAttribute('aria-hidden', 'true');
      if (!$('.modal-overlay.open') && !el.cartDrawer?.classList.contains('open')) document.body.classList.remove('modal-open');
    }
    $$('.gallery-item').forEach((button, index) => button.addEventListener('click', () => openLightbox(index)));
    $('#lightboxClose')?.addEventListener('click', closeLightbox);
    $('#lightboxPrev')?.addEventListener('click', () => showGalleryImage(state.galleryIndex - 1));
    $('#lightboxNext')?.addEventListener('click', () => showGalleryImage(state.galleryIndex + 1));
    el.lightbox?.addEventListener('click', event => { if (event.target === el.lightbox) closeLightbox(); });

    // ---------- Điều hướng mobile ----------
    function closeMobileNav() {
      el.nav?.classList.remove('open');
      el.navToggle?.setAttribute('aria-expanded', 'false');
    }
    el.navToggle?.addEventListener('click', () => {
      const opened = el.nav?.classList.toggle('open');
      el.navToggle?.setAttribute('aria-expanded', String(Boolean(opened)));
    });
    $$('.nav-link').forEach(link => link.addEventListener('click', closeMobileNav));

    // ---------- Hiệu ứng xuất hiện ----------
    const revealItems = $$('.reveal');
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
      }), { threshold: 0.12, rootMargin: '0px 0px -35px 0px' });
      revealItems.forEach(item => observer.observe(item));
    } else revealItems.forEach(item => item.classList.add('is-visible'));

    // ---------- Điều hướng đang xem ----------
    if ('IntersectionObserver' in window) {
      const sectionObserver = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        $$('.nav-link').forEach(link => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
      }), { rootMargin: '-35% 0px -55% 0px' });
      $$('main section[id]').forEach(section => sectionObserver.observe(section));
    }

    // ---------- Thanh tiến độ, header, nút lên đầu ----------
    function updateScrollUI() {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const percent = scrollable > 0 ? window.scrollY / scrollable * 100 : 0;
      if (el.progress) el.progress.style.width = `${percent}%`;
      el.header?.classList.toggle('scrolled', window.scrollY > 15);
      el.backTop?.classList.toggle('visible', window.scrollY > 500);
    }
    window.addEventListener('scroll', updateScrollUI, { passive: true });
    updateScrollUI();
    el.backTop?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    // ---------- Kéo ngang menu trên máy tính ----------
    if (el.menu) {
      let dragging = false, startX = 0, initialScroll = 0;
      el.menu.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' || event.target.closest('button')) return;
        dragging = true; startX = event.clientX; initialScroll = el.menu.scrollLeft;
      });
      el.menu.addEventListener('pointermove', event => {
        if (dragging) el.menu.scrollLeft = initialScroll - (event.clientX - startX);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => el.menu.addEventListener(type, () => { dragging = false; }));
    }

    // ---------- Phím tắt ----------
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        $$('.modal-overlay.open').forEach(modal => closeModal(modal.id));
        closeCart(); closeLightbox(); closeMobileNav();
      }
      if (el.lightbox?.classList.contains('open')) {
        if (event.key === 'ArrowRight') showGalleryImage(state.galleryIndex + 1);
        if (event.key === 'ArrowLeft') showGalleryImage(state.galleryIndex - 1);
      }
    });

    // ---------- Năm ở chân trang + loader ----------
    const year = $('#currentYear');
    if (year) year.textContent = String(new Date().getFullYear());
    const hideLoader = () => el.loader?.classList.add('is-hidden');
    window.addEventListener('load', () => window.setTimeout(hideLoader, 450), { once: true });
    window.setTimeout(hideLoader, 1800);

    // Vẽ trạng thái giỏ trống ban đầu và báo đã sẵn sàng.
    renderCart();
    console.info('Bếp Nhà Hẻm: script đã khởi tạo. Số thẻ món:', $$('.menu-card').length);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();