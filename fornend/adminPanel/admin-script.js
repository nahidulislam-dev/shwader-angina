const API_BASE = "http://localhost:5000";

/* ===== Auth: token storage + login gate ===== */
function getToken() {
  return localStorage.getItem("sa_admin_token");
}

function setToken(token) {
  localStorage.setItem("sa_admin_token", token);
}

function clearToken() {
  localStorage.removeItem("sa_admin_token");
}

// Wrapper around fetch that attaches the admin's JWT and handles
// expired/invalid sessions by bouncing back to the login screen.
async function authFetch(url, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {}),
    Authorization: token ? `Bearer ${token}` : ""
  };

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401 || res.status === 403) {
    clearToken();
    showLoginGate("Session expired, please log in again.");
    throw new Error("Not authenticated");
  }

  return res;
}

function showLoginGate(message = "") {
  document.getElementById("loginOverlay").classList.add("show");
  document.getElementById("loginError").innerText = message;
}

function hideLoginGate() {
  document.getElementById("loginOverlay").classList.remove("show");
}

async function login() {
  const phone = document.getElementById("loginPhone").value.trim();
  const password = document.getElementById("loginPassword").value;
  const errorEl = document.getElementById("loginError");
  errorEl.innerText = "";

  if (!phone || !password) {
    errorEl.innerText = "Please enter phone and password.";
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/users/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, password })
    });
    const data = await res.json();

    if (!res.ok) {
      errorEl.innerText = data.message || "Login failed";
      return;
    }

    if (data.user.role !== "admin") {
      errorEl.innerText = "This account doesn't have admin access.";
      return;
    }

    setToken(data.token);
    hideLoginGate();
    loadAll();
  } catch (err) {
    console.error(err);
    errorEl.innerText = "Could not reach the server.";
  }
}

function logout() {
  clearToken();
  showLoginGate();
}

document.getElementById("loginBtn").addEventListener("click", login);
document.getElementById("loginPassword").addEventListener("keydown", e => {
  if (e.key === "Enter") login();
});
document.getElementById("logoutBtn").addEventListener("click", (e) => {
  e.preventDefault();
  logout();
});

function loadAll() {
  loadProducts();
  loadOrders();
  loadCustomers();
}

/* ===== Sidebar section switch ===== */
function showSection(sectionId){
  document.querySelectorAll('.section').forEach(sec=>sec.classList.remove('active'));
  document.getElementById(sectionId).classList.add('active');

  document.querySelectorAll('.sidebar a').forEach(a=>a.classList.remove('active'));
  document.querySelector(`.sidebar a[onclick="showSection('${sectionId}')"]`).classList.add('active');
}

// Current editing product ID
let editingProductId = null;

// ======= LOAD PRODUCTS ======= (public read, no token needed)
async function loadProducts(){
  const res = await fetch(`${API_BASE}/api/products`);
  const products = await res.json();

  const tbody = document.querySelector("#productsTable tbody");
  tbody.innerHTML = "";

  products.forEach(p=>{
    tbody.innerHTML += `
      <tr>
        <td>${p._id}</td>
        <td>${p.name}</td>
        <td>৳${p.price}</td>
        <td>${p.stock || 0}</td>
        <td><img src="${p.image}" height="50"></td>
        <td>
          <button class="actionBtn" onclick="editProduct('${p._id}')">Edit</button>
          <button class="actionBtn" onclick="deleteProduct('${p._id}')">Delete</button>
        </td>
      </tr>
    `;
  });

  document.getElementById("totalProducts").innerText = products.length;
}

// ======= ADD PRODUCT =======
function addProduct(){
  editingProductId = null;
  showProductForm("Add New Product");
}

// ======= EDIT PRODUCT =======
function editProduct(id){
  editingProductId = id;

  fetch(`${API_BASE}/api/products/${id}`)
  .then(res => res.json())
  .then(product => {
    showProductForm("Edit Product", product);
  });
}

// ======= MODAL FORM =======
function showProductForm(title, product = {}){

  const modal = document.createElement("div");
  modal.className = "modal-overlay show";

  modal.innerHTML = `
    <div class="modal-box">
      <h2>${title}</h2>

      <label>Name:</label>
      <input id="prodName" type="text" value="${product.name || ''}">

      <label>Price:</label>
      <input id="prodPrice" type="number" value="${product.price || ''}">

      <label>Stock:</label>
      <input id="prodStock" type="number" value="${product.stock || 0}">

      <label>Description:</label>
      <textarea id="prodDesc">${product.description || ''}</textarea>

      <label>Image URL:</label>
      <input id="prodImage" type="text" value="${product.image || ''}">

      <div class="modal-actions">
        <button id="saveBtn">${editingProductId ? "Update" : "Add"}</button>
        <button id="cancelBtn">Cancel</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById("cancelBtn").onclick = () => {
    document.body.removeChild(modal);
  };

  document.getElementById("saveBtn").onclick = async () => {

    const newProduct = {
      name: document.getElementById("prodName").value,
      price: parseFloat(document.getElementById("prodPrice").value),
      stock: parseInt(document.getElementById("prodStock").value),
      description: document.getElementById("prodDesc").value,
      image: document.getElementById("prodImage").value
    };

    try {
      if(editingProductId){
        await authFetch(`${API_BASE}/api/products/${editingProductId}`,{
          method:"PUT",
          headers:{"Content-Type":"application/json"},
          body: JSON.stringify(newProduct)
        });
      }else{
        await authFetch(`${API_BASE}/api/products`,{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body: JSON.stringify(newProduct)
        });
      }
    } catch (err) {
      return; // authFetch already redirected to login on 401/403
    }

    document.body.removeChild(modal);
    loadProducts();
  };
}

// ======= DELETE PRODUCT =======
async function deleteProduct(id){
  if(confirm("Are you sure you want to delete this product?")){
    try {
      await authFetch(`${API_BASE}/api/products/${id}`, {method:"DELETE"});
      loadProducts();
    } catch (err) {
      // authFetch already redirected to login on 401/403
    }
  }
}

// ======= LOAD ORDERS ======= (admin only)
async function loadOrders(){
  let res;
  try {
    res = await authFetch(`${API_BASE}/api/orders`);
  } catch (err) {
    return;
  }
  const orders = await res.json();

  const tbody = document.querySelector("#ordersTable tbody");
  tbody.innerHTML = "";

  orders.forEach(o=>{
    const paymentLabel = o.payment === "Cash"
      ? "Cash on Delivery"
      : `${o.payment || "Online"} (${o.paymentStatus || "Unpaid"})`;

    tbody.innerHTML += `
      <tr>
        <td>${o._id}</td>
        <td>${o.customer || "Guest"}</td>
        <td>${o.phone}</td>
        <td>${o.items.length}</td>
        <td>৳${o.total}</td>
        <td>${o.status}</td>
        <td>${paymentLabel}</td>
        <td>View</td>
      </tr>
    `;
  });

  document.getElementById("totalOrders").innerText = orders.length;
}

// ======= LOAD CUSTOMERS ======= (admin only)
async function loadCustomers(){
  let res;
  try {
    res = await authFetch(`${API_BASE}/api/users`);
  } catch (err) {
    return;
  }
  const users = await res.json();

  const tbody = document.querySelector("#customersTable tbody");
  tbody.innerHTML = "";

  users.forEach(u=>{
    tbody.innerHTML += `
      <tr>
        <td>${u._id}</td>
        <td>${u.name}</td>
        <td>${u.email || ''}</td>
        <td>${u.phone}</td>
        <td>View</td>
      </tr>
    `;
  });

  document.getElementById("totalCustomers").innerText = users.length;
}

// ======= INITIAL LOAD =======
if (getToken()) {
  loadAll();
} else {
  showLoginGate();
  // Still show product list (public data) behind the gate so the
  // dashboard count isn't empty before login.
  loadProducts();
}
