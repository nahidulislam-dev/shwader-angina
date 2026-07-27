let cart = [];
let currentSlide = 0;

/* ===== Banner Slider ===== */
const slides = document.querySelectorAll(".banner .slide");

function showNextBanner() {
  slides.forEach(slide => slide.classList.remove("active"));
  currentSlide = (currentSlide + 1) % slides.length;
  slides[currentSlide].classList.add("active");
}

setInterval(showNextBanner, 4000);

/* ===== Fetch Products ===== */
fetch("http://localhost:5000/api/products")
  .then(res => res.json())
  .then(data => {
    const items = document.getElementById("items");
    items.innerHTML = data.map(p => `
      <div class="card">
        <img src="${p.image}" alt="${p.name}">
        <h3>${p.name}</h3>
        <p>${p.description}</p>
        <p>৳${p.price}</p>
        ${
          p.stock > 0
            ? `<button onclick="addToCart('${p._id}','${p.name.replace(/'/g, "\\'")}',${p.price},${p.stock},'${(p.image || '').replace(/'/g, "\\'")}')">Add to Cart</button>`
            : `<span class="out-stock">Out of Stock</span>`
        }
      </div>
    `).join("");
  })
  .catch(err => console.error("Product load error:", err));

/* ===== Cart Functions =====
   Cart items are keyed by the product's real MongoDB _id (was previously
   the undefined p.id, which made every product collapse into one cart
   line — this is what "adding different products just bumps quantity"
   was caused by). */
function addToCart(id, name, price, stock, image) {
  const item = cart.find(i => i.id === id);

  if (item) {
    if (item.qty < stock) item.qty++;
    else return alert("Stock limit reached");
  } else {
    cart.push({ id, name, price, qty: 1, stock, image });
  }
  updateCart();
}

function updateCart() {
  document.getElementById("cartDot").innerText =
    cart.reduce((sum, i) => sum + i.qty, 0);

  const cartDiv = document.getElementById("cartItems");
  let total = 0;

  if (cart.length === 0) {
    cartDiv.innerHTML = `<p class="cart-empty">Your cart is empty.</p>`;
  } else {
    cartDiv.innerHTML = cart.map(item => {
      const lineTotal = item.price * item.qty;
      total += lineTotal;
      return `
        <div class="cart-item">
          <img class="cart-item-img" src="${item.image || ''}" alt="${item.name}">
          <div class="cart-item-info">
            <span class="cart-item-name">${item.name}</span>
            <span class="cart-item-price">৳${item.price} each</span>
          </div>
          <div class="cart-item-qty">
            <button class="qty-btn" onclick="changeQty('${item.id}','-')" aria-label="Decrease quantity">−</button>
            <span class="qty-value">${item.qty}</span>
            <button class="qty-btn" onclick="changeQty('${item.id}','+')" aria-label="Increase quantity">+</button>
          </div>
          <span class="cart-item-total">৳${lineTotal}</span>
          <button class="remove-btn" onclick="removeItem('${item.id}')" aria-label="Remove ${item.name}">🗑</button>
        </div>
      `;
    }).join("");
  }

  document.getElementById("totalPrice").innerText = total;
}

function changeQty(id, op) {
  const item = cart.find(i => i.id === id);
  if (!item) return;

  if (op === "+" && item.qty < item.stock) item.qty++;
  if (op === "-") {
    if (item.qty > 1) item.qty--;
    else return removeItem(id); // going below 1 removes the item
  }
  updateCart();
}

function removeItem(id) {
  cart = cart.filter(i => i.id !== id);
  updateCart();
}

/* ===== Checkout ===== */
function openCheckout() {
  if (cart.length === 0) return alert("Cart empty");
  updateCart();
  document.getElementById("checkoutModal").classList.add("show");
}

function closeCheckout() {
  document.getElementById("checkoutModal").classList.remove("show");
}

/* ===== Payment method selection highlight ===== */
document.querySelectorAll('input[name="pay"]').forEach(radio => {
  radio.addEventListener("change", () => {
    document.querySelectorAll(".pay-option").forEach(opt =>
      opt.classList.toggle("selected", opt.querySelector('input[name="pay"]').checked)
    );
  });
});

/* ===== Place Order ===== */
const API_BASE = "http://localhost:5000";

function placeOrder() {
  const order = {
    customer: document.getElementById("name").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    address: document.getElementById("address").value.trim(),
    payment: document.querySelector('input[name="pay"]:checked').value,
    items: cart,
    total: cart.reduce((t, i) => t + i.price * i.qty, 0)
  };

  if (!order.customer || !order.phone || !order.address) {
    return alert("Please fill all fields");
  }

  const confirmBtn = document.getElementById("confirmBtn");
  confirmBtn.disabled = true;
  confirmBtn.innerText = "Processing...";

  if (order.payment === "Cash") {
    // Cash on Delivery -> save order directly, no gateway involved
    fetch(`${API_BASE}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(order)
    })
      .then(res => {
        if (!res.ok) throw new Error("Order failed");
        return res.json();
      })
      .then(() => {
        alert("Order placed successfully! Pay cash on delivery.");
        cart = [];
        updateCart();
        closeCheckout();
      })
      .catch(err => {
        console.error(err);
        alert("Order failed! Try again.");
      })
      .finally(() => {
        confirmBtn.disabled = false;
        confirmBtn.innerText = "Confirm Order";
      });
    return;
  }

  // Online Payment -> ask backend to open an SSLCommerz session,
  // then redirect the whole page to the hosted gateway page.
  // The cart is cleared only after we return from a successful payment
  // (see payment-success.html), not here.
  fetch(`${API_BASE}/api/payment/init`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order)
  })
    .then(res => {
      if (!res.ok) throw new Error("Could not start payment");
      return res.json();
    })
    .then(data => {
      if (!data.url) throw new Error("No payment URL returned");
      window.localStorage.setItem("sa_pending_tran_id", data.tran_id);
      window.location.href = data.url; // hand off to SSLCommerz hosted page
    })
    .catch(err => {
      console.error(err);
      alert("Could not start online payment. Try Cash on Delivery instead.");
      confirmBtn.disabled = false;
      confirmBtn.innerText = "Confirm Order";
    });
}
