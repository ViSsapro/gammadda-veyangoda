let selectedOrderItem = { name: "", price: "" };

const STATUS_LABELS_SI = {
    "Pending": "භාරගෙන ඇත (Pending)",
    "Processing": "දැන් හද හදා ඉන්නේ (Processing)",
    "Out for Delivery": "ඩිලිවරි එකට භාර දුන්නා (Out for Delivery)",
    "Completed": "ඕඩරය සම්පූර්ණයි (Completed)"
};

const BOOKING_STATUS_LABELS = {
    "Pending": "Pending (සලකා බලමින් පවතී)",
    "Approved": "Approved (අනුමත කළා)",
    "Declined": "Declined (ප්‍රතික්ෂේප කළා)"
};

const STATUS_FLOW = ["Pending", "Processing", "Out for Delivery", "Completed"];

// Live polling state for Admin/Staff page
let knownOrderIds = null;
let knownBookingIds = null;
let liveSyncTimer = null;

// Menu Filter Function (Customer Page)
function filterMenu(category, clickedBtn) {
    const cards = document.querySelectorAll('.menu-card');
    const buttons = document.querySelectorAll('.filter-btn');

    buttons.forEach(btn => btn.classList.remove('active'));
    if (clickedBtn) clickedBtn.classList.add('active');

    cards.forEach(card => {
        if (category === 'all' || card.getAttribute('data-category') === category) {
            card.style.display = 'flex';
        } else {
            card.style.display = 'none';
        }
    });
}

// ---------- Customer Order Modal & API ----------

function openOrderModal(itemName, itemPrice) {
    selectedOrderItem = { name: itemName, price: itemPrice };
    document.getElementById("orderItemSummary").textContent = `${itemName} — ${itemPrice}`;
    document.getElementById("orderConfirmation").style.display = "none";
    document.getElementById("orderModal").classList.add("show");
}

function closeOrderModal() {
    document.getElementById("orderModal").classList.remove("show");
}

async function submitCustomerOrder(e) {
    e.preventDefault();
    const payload = {
        customer_name: document.getElementById("orderCustName").value,
        phone: document.getElementById("orderCustPhone").value,
        address: document.getElementById("orderCustAddress").value,
        qty: document.getElementById("orderQty").value,
        note: document.getElementById("orderNote").value,
        item_name: selectedOrderItem.name,
        item_price: selectedOrderItem.price
    };

    const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const data = await res.json();

    const confirmBox = document.getElementById("orderConfirmation");
    if (res.ok && data.order) {
        confirmBox.style.display = "block";
        confirmBox.innerHTML = `
            <strong>${data.message}</strong><br>
            ඔබගේ Order ID එක: <strong>${data.order.order_id}</strong><br>
            <small>පහළ "ඕඩර් තත්ත්වය" (Track Order) කොටසේ මේ Order ID එක දාලා Live Status එක බලාගන්න පුළුවන්.</small>
        `;
        e.target.reset();
        document.getElementById("trackInput").value = data.order.order_id;
    } else {
        confirmBox.style.display = "block";
        confirmBox.innerHTML = `<span style="color:#f87171;">${data.error || "දෝෂයක් සිදුවිය."}</span>`;
    }
}

// ---------- Customer Live Order Tracker ----------

async function trackOrder(e) {
    e.preventDefault();
    const query = document.getElementById("trackInput").value.trim();
    const resultDiv = document.getElementById("trackResult");
    if (!query) return;

    const res = await fetch(`/api/orders/track?query=${encodeURIComponent(query)}`);
    const data = await res.json();

    if (!res.ok) {
        resultDiv.innerHTML = `<p class="error-msg">${data.error}</p>`;
        return;
    }

    const currentIdxMap = {
        "Pending": 0,
        "Processing": 1,
        "Out for Delivery": 2,
        "Completed": 3
    };

    resultDiv.innerHTML = data.orders.map(order => {
        const isCompleted = order.status === "Completed";
        const activeStep = currentIdxMap[order.status] ?? 0;
        const safeStatusClass = order.status.replace(/[^a-zA-Z0-9 ]/g, "");

        const stepsHtml = STATUS_FLOW.map((st, idx) => {
            const isStepDone = idx <= activeStep;
            const stepClass = isCompleted && idx === 3
                ? "done completed-step"
                : (isStepDone ? "done" : "");
            const checkPrefix = isCompleted && idx === 3 ? '<span class="green-check-icon">✓</span> ' : "";
            return `<div class="step-pill ${stepClass}">${checkPrefix}${STATUS_LABELS_SI[st]}</div>`;
        }).join("");

        const badgeContent = isCompleted
            ? `<span class="green-check-icon">✓</span> ${STATUS_LABELS_SI[order.status]}`
            : (STATUS_LABELS_SI[order.status] || order.status);

        return `
            <div class="tracked-order-card ${isCompleted ? "completed-card" : ""}">
                <div class="tracked-top">
                    <div>
                        <strong>Order ID: ${escapeHtml(order.order_id)}</strong> — ${escapeHtml(order.item_name)} (x${order.qty})
                        <div class="muted-text" style="font-size:0.85rem;">${escapeHtml(order.customer_name)} | ${escapeHtml(order.created_at)}</div>
                    </div>
                    <span class="status-badge status-${safeStatusClass}">${badgeContent}</span>
                </div>
                <div class="progress-steps">${stepsHtml}</div>
            </div>
        `;
    }).join("");
}

// ---------- Customer Table Booking & Tracker ----------

async function sendBooking(e) {
    e.preventDefault();
    const payload = {
        customer_name: document.getElementById('custName').value,
        phone: document.getElementById('custPhone').value,
        date: document.getElementById('bookDate').value,
        guests: document.getElementById('guestCount').value,
        note: document.getElementById('specialNote').value
    };

    const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const data = await res.json();

    const feedback = document.getElementById("bookingFeedback");
    feedback.style.display = "block";
    if (res.ok && data.booking) {
        feedback.innerHTML = `
            <strong>${data.message}</strong><br>
            ඔබගේ Booking ID එක: <strong>${data.booking.booking_id}</strong><br>
            <small>Staff Panel වෙතින් Approve හෝ Declined කළ පසු පහළින් Booking ID එක දාලා තත්ත්වය බලන්න.</small>
        `;
        e.target.reset();
        document.getElementById("bookingTrackInput").value = data.booking.booking_id;
    } else {
        feedback.innerHTML = `<span style="color:#f87171;">${data.error || "දෝෂයක් සිදුවිය."}</span>`;
    }
}

async function trackBooking(e) {
    e.preventDefault();
    const query = document.getElementById("bookingTrackInput").value.trim();
    const resultDiv = document.getElementById("bookingTrackResult");
    if (!query) return;

    const res = await fetch(`/api/bookings/track?query=${encodeURIComponent(query)}`);
    const data = await res.json();

    if (!res.ok) {
        resultDiv.innerHTML = `<p class="error-msg">${data.error}</p>`;
        return;
    }

    resultDiv.innerHTML = data.bookings.map(b => {
        const safeClass = b.status.replace(/[^a-zA-Z0-9 ]/g, "");
        return `
            <div class="tracked-order-card" style="padding:14px;">
                <div class="tracked-top" style="margin-bottom:4px;">
                    <div>
                        <strong>${escapeHtml(b.booking_id)}</strong> — ${escapeHtml(b.date)} (${escapeHtml(b.guests)})
                        <div class="muted-text" style="font-size:0.82rem;">${escapeHtml(b.customer_name)} (${escapeHtml(b.phone)})</div>
                    </div>
                    <span class="status-badge status-${safeClass}">${BOOKING_STATUS_LABELS[b.status] || b.status}</span>
                </div>
            </div>
        `;
    }).join("");
}

// ---------- Live Notification Sound, Toast & Browser Alert ----------

function ensureToastContainer() {
    let container = document.getElementById("liveToastContainer");
    if (!container) {
        container = document.createElement("div");
        container.id = "liveToastContainer";
        container.className = "live-toast-container";
        document.body.appendChild(container);
    }
    return container;
}

function playNotificationSound() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
    } catch (_) {
        // Ignore audio autoplay blocks
    }
}

function showLiveNotification(title, message) {
    playNotificationSound();

    const container = ensureToastContainer();
    const toast = document.createElement("div");
    toast.className = "live-toast";
    toast.innerHTML = `
        <div class="live-toast-title">
            <span><i class="fa-solid fa-bell"></i> ${escapeHtml(title)}</span>
            <button type="button" style="background:none;border:none;color:#a8a29e;cursor:pointer;font-size:1.1rem;" onclick="this.closest('.live-toast').remove()">&times;</button>
        </div>
        <div>${escapeHtml(message)}</div>
    `;
    container.prepend(toast);

    setTimeout(() => {
        if (toast.parentElement) toast.remove();
    }, 8000);

    if ("Notification" in window && Notification.permission === "granted") {
        try {
            new Notification(title, { body: message });
        } catch (_) {}
    }
}

async function pollLiveUpdates() {
    if (!document.body.classList.contains("staff-page-body")) return;
    const dashCard = document.getElementById("staffDashboardCard");
    if (!dashCard || dashCard.style.display === "none") return;

    try {
        const [ordersRes, bookingsRes] = await Promise.all([
            fetch("/api/staff/orders"),
            fetch("/api/staff/bookings")
        ]);
        if (!ordersRes.ok || !bookingsRes.ok) return;

        const ordersData = await ordersRes.json();
        const bookingsData = await bookingsRes.json();

        const currentOrderIds = (ordersData.orders || []).map(o => o.order_id);
        const currentBookingIds = (bookingsData.bookings || []).map(b => b.booking_id);

        let ordersChanged = false;
        let bookingsChanged = false;

        if (knownOrderIds !== null) {
            const newOrders = (ordersData.orders || []).filter(o => !knownOrderIds.includes(o.order_id));
            if (newOrders.length > 0) {
                ordersChanged = true;
                newOrders.forEach(o => {
                    showLiveNotification(
                        "නව ඕඩරයක් ආවා! (New Order)",
                        `#${o.order_id} • ${o.item_name} (x${o.qty}) — ${o.customer_name}`
                    );
                });
            }
            if (currentOrderIds.join(",") !== knownOrderIds.join(",")) {
                ordersChanged = true;
            }
        }

        if (knownBookingIds !== null) {
            const newBookings = (bookingsData.bookings || []).filter(b => !knownBookingIds.includes(b.booking_id));
            if (newBookings.length > 0) {
                bookingsChanged = true;
                newBookings.forEach(b => {
                    showLiveNotification(
                        "නව Table Booking එකක් ආවා!",
                        `#${b.booking_id} • ${b.date} (${b.guests}) — ${b.customer_name}`
                    );
                });
            }
            if (currentBookingIds.join(",") !== knownBookingIds.join(",")) {
                bookingsChanged = true;
            }
        }

        knownOrderIds = currentOrderIds;
        knownBookingIds = currentBookingIds;

        if (ordersChanged) {
            renderOrdersList(ordersData.orders || []);
        }
        if (bookingsChanged || true) {
            renderBookingsUI(bookingsData.bookings || [], bookingsData.pending_count || 0);
        }
    } catch (_) {}
}

function startLiveSync() {
    if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
    }
    if (liveSyncTimer) clearInterval(liveSyncTimer);
    liveSyncTimer = setInterval(pollLiveUpdates, 3000);
}

function stopLiveSync() {
    if (liveSyncTimer) {
        clearInterval(liveSyncTimer);
        liveSyncTimer = null;
    }
    knownOrderIds = null;
    knownBookingIds = null;
}

// ---------- Dedicated Staff Page ----------

function showStaffLoggedInUI() {
    const loginCard = document.getElementById("staffLoginCard");
    const dashCard = document.getElementById("staffDashboardCard");
    const headerActions = document.getElementById("staffHeaderActions");
    if (loginCard) loginCard.style.display = "none";
    if (dashCard) dashCard.style.display = "block";
    if (headerActions) headerActions.style.display = "flex";
    loadStaffOrders(true);
    loadStaffBookings(true);
    startLiveSync();
}

function showStaffLoggedOutUI() {
    stopLiveSync();
    const loginCard = document.getElementById("staffLoginCard");
    const dashCard = document.getElementById("staffDashboardCard");
    const headerActions = document.getElementById("staffHeaderActions");
    if (loginCard) loginCard.style.display = "block";
    if (dashCard) dashCard.style.display = "none";
    if (headerActions) headerActions.style.display = "none";
}

async function staffLogin(e) {
    e.preventDefault();
    const username = document.getElementById("staffUser").value;
    const password = document.getElementById("staffPass").value;
    const errEl = document.getElementById("staffLoginError");

    const res = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
    });
    const data = await res.json();

    if (res.ok && data.logged_in) {
        errEl.textContent = "";
        e.target.reset();
        showStaffLoggedInUI();
    } else {
        errEl.textContent = data.error || "Login අසාර්ථකයි.";
    }
}

async function staffLogout() {
    await fetch("/api/staff/logout", { method: "POST" });
    showStaffLoggedOutUI();
}

function switchStaffTab(tabName, btnEl) {
    document.querySelectorAll(".staff-tab").forEach(b => b.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");

    document.getElementById("staffOrdersTab").style.display = tabName === "orders" ? "block" : "none";
    document.getElementById("staffBookingsTab").style.display = tabName === "bookings" ? "block" : "none";
    document.getElementById("staffMenuTab").style.display = tabName === "menu-manager" ? "block" : "none";

    if (tabName === "orders") {
        loadStaffOrders();
    } else if (tabName === "bookings") {
        loadStaffBookings();
    } else if (tabName === "menu-manager") {
        loadStaffMenu();
    }
}

function renderOrdersList(orders) {
    const listEl = document.getElementById("staffOrdersList");
    if (!listEl) return;

    if (!orders.length) {
        listEl.innerHTML = `<p class="muted-text">තවම ඕඩර්ස් ඇවිත් නැහැ.</p>`;
        return;
    }

    listEl.innerHTML = orders.map(o => {
        const isCompleted = o.status === "Completed";
        const controlsHtml = isCompleted
            ? `
                <span class="completed-badge-locked" title="ඕඩරය සම්පූර්ණ කර ඇත; නැවත වෙනස් කළ නොහැක">
                    <span class="green-check-icon">✓</span> Completed
                </span>
                <select class="locked-select" disabled tabindex="-1">
                    <option value="Completed" selected>Completed (කම්ප්ලීට් කළා)</option>
                </select>
            `
            : `
                <select onchange="updateOrderStatus('${escapeJs(o.order_id)}', this.value)">
                    <option value="Pending" ${o.status === "Pending" ? "selected" : ""}>Pending (භාරගත්තා)</option>
                    <option value="Processing" ${o.status === "Processing" ? "selected" : ""}>Processing (හද හදා ඉන්නේ)</option>
                    <option value="Out for Delivery" ${o.status === "Out for Delivery" ? "selected" : ""}>Out for Delivery (ඩිලිවරි එකට දුන්නා)</option>
                    <option value="Completed">Completed (කම්ප්ලීට් කළා)</option>
                </select>
            `;

        return `
            <div class="staff-order-card ${isCompleted ? "completed-order" : ""}">
                <div class="staff-order-meta">
                    <strong>#${escapeHtml(o.order_id)}</strong> — ${escapeHtml(o.item_name)} (x${o.qty}) • <span class="price">${escapeHtml(o.item_price)}</span>
                    <p>Customer: <strong>${escapeHtml(o.customer_name)}</strong> (${escapeHtml(o.phone)}) | Address: ${escapeHtml(o.address)}</p>
                    <p>Note: ${escapeHtml(o.note)} | Time: ${escapeHtml(o.created_at)}</p>
                </div>
                <div class="staff-order-controls">
                    ${controlsHtml}
                </div>
            </div>
        `;
    }).join("");
}

async function loadStaffOrders(initialSeed = false) {
    const listEl = document.getElementById("staffOrdersList");
    if (!listEl) return;

    const res = await fetch("/api/staff/orders");
    const data = await res.json();

    if (!res.ok) {
        listEl.innerHTML = `<p class="error-msg">${data.error}</p>`;
        return;
    }

    const orders = data.orders || [];
    if (initialSeed) {
        knownOrderIds = orders.map(o => o.order_id);
    }
    renderOrdersList(orders);
}

async function updateOrderStatus(orderId, newStatus) {
    const res = await fetch(`/api/staff/orders/${encodeURIComponent(orderId)}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
    });
    if (res.ok) {
        loadStaffOrders();
    }
}

function renderBookingsUI(bookings, pendingCount) {
    const listEl = document.getElementById("staffBookingsList");
    const bannerEl = document.getElementById("bookingNotificationBanner");
    const badgeEl = document.getElementById("pendingBookingBadge");
    if (!listEl) return;

    const count = Number(pendingCount || 0);
    if (badgeEl) {
        badgeEl.textContent = String(count);
        badgeEl.style.display = count > 0 ? "inline-block" : "none";
    }
    if (bannerEl) {
        if (count > 0) {
            bannerEl.style.display = "flex";
            bannerEl.innerHTML = `
                <span><i class="fa-solid fa-bell"></i> <strong>නව වෙන්කරවා ගැනීමේ ඉල්ලීම් ${count}ක්</strong> ඇවිත් තියෙනවා! Approve කරනවද නැද්ද කියලා තීරණය කරන්න.</span>
                <button type="button" class="btn-small" onclick="switchStaffTab('bookings', document.querySelectorAll('.staff-tab')[1])">බලන්න</button>
            `;
        } else {
            bannerEl.style.display = "none";
        }
    }

    if (!bookings.length) {
        listEl.innerHTML = `<p class="muted-text">තවම වෙන්කරවා ගැනීම් ඇවිත් නැහැ.</p>`;
        return;
    }

    listEl.innerHTML = bookings.map(b => {
        const safeClass = b.status.replace(/[^a-zA-Z0-9 ]/g, "");
        const actionButtons = b.status === "Pending"
            ? `
                <button type="button" class="btn-approve" onclick="updateBookingStatus('${escapeJs(b.booking_id)}', 'Approved')">✓ Approve</button>
                <button type="button" class="btn-decline" onclick="updateBookingStatus('${escapeJs(b.booking_id)}', 'Declined')">✕ Declined</button>
            `
            : `<span class="status-badge status-${safeClass}">${BOOKING_STATUS_LABELS[b.status] || b.status}</span>`;

        return `
            <div class="staff-order-card">
                <div class="staff-order-meta">
                    <strong>#${escapeHtml(b.booking_id)}</strong> — ${escapeHtml(b.date)} • <span class="price">${escapeHtml(b.guests)}</span>
                    <p>Customer: <strong>${escapeHtml(b.customer_name)}</strong> (${escapeHtml(b.phone)})</p>
                    <p>Note: ${escapeHtml(b.note)} | Time: ${escapeHtml(b.created_at)}</p>
                </div>
                <div class="staff-order-controls">
                    ${actionButtons}
                </div>
            </div>
        `;
    }).join("");
}

async function loadStaffBookings(initialSeed = false) {
    const res = await fetch("/api/staff/bookings");
    const data = await res.json();
    if (!res.ok) return;

    const bookings = data.bookings || [];
    if (initialSeed) {
        knownBookingIds = bookings.map(b => b.booking_id);
    }
    renderBookingsUI(bookings, data.pending_count || 0);
}

async function updateBookingStatus(bookingId, newStatus) {
    const res = await fetch(`/api/staff/bookings/${encodeURIComponent(bookingId)}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
    });
    if (res.ok) {
        loadStaffBookings();
    }
}

async function loadStaffMenu() {
    const listEl = document.getElementById("staffMenuList");
    if (!listEl) return;
    listEl.innerHTML = `<p class="muted-text">Loading items...</p>`;

    const res = await fetch("/api/menu");
    const data = await res.json();

    if (!res.ok || !Array.isArray(data.menu)) {
        listEl.innerHTML = `<p class="error-msg">Items load කරන්න බැරි වුණා.</p>`;
        return;
    }

    if (!data.menu.length) {
        listEl.innerHTML = `<p class="muted-text">දැනට items කිසිවක් නැහැ.</p>`;
        return;
    }

    listEl.innerHTML = data.menu.map(item => `
        <div class="staff-menu-row">
            <div class="staff-menu-left">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="staff-menu-thumb">
                <div>
                    <strong>${escapeHtml(item.name)}</strong>
                    <div class="price" style="font-size: 0.92rem;">${escapeHtml(item.price)}</div>
                </div>
            </div>
            <button type="button" class="btn-remove-item" onclick="removeMenuItem(${Number(item.id)})">
                &minus; Remove
            </button>
        </div>
    `).join("");
}

async function addMenuItem(e) {
    e.preventDefault();
    const feedback = document.getElementById("addItemFeedback");
    feedback.textContent = "";

    const payload = {
        name: document.getElementById("newItemName").value,
        price: document.getElementById("newItemPrice").value,
        category: document.getElementById("newItemCategory").value,
        image: document.getElementById("newItemImage").value,
        description: document.getElementById("newItemDesc").value
    };

    const res = await fetch("/api/staff/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (res.ok) {
        feedback.textContent = `"${data.item.name}" Menu එකට Add වුණා!`;
        e.target.reset();
        await loadStaffMenu();
    } else {
        feedback.innerHTML = `<span style="color:#f87171;">${data.error || "Add කිරීමට නොහැකි විය."}</span>`;
    }
}

async function removeMenuItem(itemId) {
    const res = await fetch(`/api/staff/menu/${itemId}`, {
        method: "DELETE"
    });
    if (res.ok) {
        await loadStaffMenu();
    }
}

// Helpers
function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeJs(str) {
    return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

// Page Init: Staff Session Check + Scroll Reveal Animation
document.addEventListener("DOMContentLoaded", async () => {
    if (document.body.classList.contains("staff-page-body")) {
        const res = await fetch("/api/staff/status");
        const data = await res.json();
        if (data.logged_in) {
            showStaffLoggedInUI();
        } else {
            showStaffLoggedOutUI();
        }
    }

    const revealTargets = document.querySelectorAll(
        "section .section-title, .about-img, .about-content, .menu-card, .tracker-box, .booking-container .contact-details, .booking-container .booking-form"
    );

    revealTargets.forEach((el, index) => {
        el.classList.add("reveal");
        if (el.classList.contains("menu-card")) {
            el.style.transitionDelay = `${(index % 3) * 0.1}s`;
        }
    });

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("active");
                } else {
                    entry.target.classList.remove("active");
                }
            });
        },
        {
            threshold: 0.12,
            rootMargin: "0px 0px -30px 0px"
        }
    );

    revealTargets.forEach((el) => observer.observe(el));
});