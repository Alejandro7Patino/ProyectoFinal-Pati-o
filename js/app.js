
// Requisitos: datos asíncronos via fetch(JSON), HTML generado por JS, uso de librería externa (SweetAlert2), flujo de compra completo, sin console.log ni alert/prompt/confirm visibles para el usuario.

// -------------------- Config --------------------
const STORAGE = {
  CART: "eco_cart",
  ORDERS: "eco_orders",
  USER: "eco_user"
};

// -------------------- Estado --------------------
let productos = [];
let carrito = {};

// -------------------- Utilidades --------------------
const $ = (sel, ctx=document) => ctx.querySelector(sel);
const $$ = (sel, ctx=document) => Array.from(ctx.querySelectorAll(sel));

function currency(n) { return `$${n.toFixed(2)}`; }

function saveLS(key, value){ localStorage.setItem(key, JSON.stringify(value)); }
function readLS(key, fallback){ try{ return JSON.parse(localStorage.getItem(key)) ?? fallback }catch{ return fallback }}

// Toast usando SweetAlert2
function toast(text){
  // Uso de Toasts para feedback rápido sin bloquear el UI
  Swal.fire({ toast:true, position:"top-end", timer:2000, showConfirmButton:false, icon:"success", title:text });
}

// Modal de errores/avisos
function modal(title, text, icon="info"){
  return Swal.fire({ title, text, icon, confirmButtonText: "OK" });
}

// -------------------- Carga de datos --------------------
async function cargarProductos(){
  
  const res = await fetch("data/products.json");
  if(!res.ok) throw new Error("No se pudo cargar el catálogo");
  productos = await res.json();
}

// -------------------- Render raíz --------------------
function renderApp(){
  const app = $("#app");
  app.innerHTML = `
    <section class="container">
      <div class="grid" id="product-grid"></div>
    </section>
  `;
  renderProductos(productos);
  renderCarritoDrawer();
}

// Generar tarjetas de producto desde JS
function renderProductos(list){
  const grid = $("#product-grid");
  grid.innerHTML = "";
  list.forEach(p => {
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      <h3>${p.nombre}</h3>
      <p class="muted">${p.descripcion}</p>
      <div class="price-stock">
        <span class="price">${currency(p.precio)}</span>
        <span class="muted">Stock: ${p.stock}</span>
      </div>
      <div class="qty-row">
        <label for="qty-${p.id}">Cant.</label>
        <input id="qty-${p.id}" type="number" min="1" max="${p.stock}" value="1" class="qty" />
        <button data-add="${p.id}">Agregar</button>
      </div>
    `;
    grid.appendChild(card);
  });
  // Eventos de agregar
  $$("#product-grid [data-add]").forEach(btn=>{
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-add");
      const p = productos.find(x=>x.id===id);
      const qtyInput = $(`#qty-${id}`);
      const qty = Math.max(1, Math.min(p.stock, parseInt(qtyInput.value || "1", 10)));
      addToCart(p, qty);
    });
  });
}

// -------------------- Carrito --------------------
function loadCart(){
  carrito = readLS(STORAGE.CART, {});
  updateCartCount();
}

function persistCart(){
  saveLS(STORAGE.CART, carrito);
  updateCartCount();
}

function updateCartCount(){
  const count = Object.values(carrito).reduce((acc, item)=> acc + item.qty, 0);
  $("#cart-count").textContent = count;
}

function addToCart(producto, qty){
  const current = carrito[producto.id]?.qty || 0;
  const newQty = current + qty;
  if(newQty > producto.stock){
    modal("Stock insuficiente", `Solo hay ${producto.stock} unidades disponibles.`, "warning");
    return;
  }
  carrito[producto.id] = { producto, qty: newQty };
  persistCart();
  renderCartDrawerBody();
  openCart();
  toast("Producto agregado");
}

function removeFromCart(id){
  delete carrito[id];
  persistCart();
  renderCartDrawerBody();
  toast("Producto eliminado");
}

function setQty(id, qty){
  const item = carrito[id];
  if(!item) return;
  if(qty < 1){ removeFromCart(id); return; }
  if(qty > item.producto.stock){
    modal("Stock insuficiente", `Máximo ${item.producto.stock} unidades.`, "warning");
    return;
  }
  item.qty = qty;
  persistCart();
  renderCartDrawerBody();
}

function cartTotal(){
  return Object.values(carrito).reduce((sum,i)=> sum + i.qty * i.producto.precio, 0);
}

// -------------------- Drawer Carrito --------------------
function renderCarritoDrawer(){
  const drawer = $("#cart-drawer");
  drawer.innerHTML = `
    <h2>Tu carrito</h2>
    <div id="cart-items"></div>
    <div class="cart-footer">
      <div class="total">Total <span id="cart-total">$0.00</span></div>
      <div class="actions">
        <button id="btn-clear" style="background: var(--danger)">Vaciar</button>
        <button id="btn-checkout" style="background: var(--brand)">Finalizar compra</button>
      </div>
    </div>
  `;
  renderCartDrawerBody();

  $("#btn-clear").addEventListener("click", ()=>{
    carrito = {};
    persistCart();
    renderCartDrawerBody();
    toast("Carrito vacío");
  });

  $("#btn-checkout").addEventListener("click", openCheckout);
}

function renderCartDrawerBody(){
  const wrap = $("#cart-items");
  const ids = Object.keys(carrito);
  if(ids.length === 0){
    wrap.innerHTML = `<p class="muted">Tu carrito está vacío.</p>`;
  } else {
    wrap.innerHTML = "";
    ids.forEach(id=>{
      const {producto, qty} = carrito[id];
      const row = document.createElement("div");
      row.className = "cart-item";
      row.innerHTML = `
        <div class="name">${producto.nombre}</div>
        <div class="unit">${currency(producto.precio)}</div>
        <input class="qty" type="number" min="1" max="${producto.stock}" value="${qty}" data-qty="${id}" />
        <div class="subtotal">${currency(producto.precio * qty)}</div>
        <button class="remove" data-remove="${id}">✕</button>
      `;
      wrap.appendChild(row);
    });

    $$("input[data-qty]").forEach(inp=>{
      inp.addEventListener("change", e=>{
        const id = inp.getAttribute("data-qty");
        const val = parseInt(e.target.value || "1",10);
        setQty(id, val);
      });
    });
    $$("button[data-remove]").forEach(btn=>{
      btn.addEventListener("click", ()=> removeFromCart(btn.getAttribute("data-remove")));
    });
  }
  $("#cart-total").textContent = currency(cartTotal());
}

// -------------------- Checkout --------------------
function openCheckout(){
  // Formulario con datos precargados
  const user = readLS(STORAGE.USER, {
    nombre: "Alejandro Patiño",
    email: "alejandro@example.com",
    direccion: "Córdoba Capital",
    metodo: "tarjeta"
  });

  const formHtml = `
    <form id="checkout-form" class="form" autocomplete="on">
      <div class="row">
        <input name="nombre" placeholder="Nombre" required value="${user.nombre}"/>
        <input name="email" type="email" placeholder="Email" required value="${user.email}"/>
      </div>
      <input name="direccion" placeholder="Dirección de entrega" required value="${user.direccion}"/>
      <select name="metodo" required>
        <option value="tarjeta" ${user.metodo==="tarjeta"?"selected":""}>Tarjeta</option>
        <option value="transferencia" ${user.metodo==="transferencia"?"selected":""}>Transferencia</option>
        <option value="efectivo" ${user.metodo==="efectivo"?"selected":""}>Efectivo</option>
      </select>
      <p class="note">Los campos se precargan para agilizar tu compra.</p>
      <button type="submit" style="background:var(--brand)">Confirmar compra (${currency(cartTotal())})</button>
    </form>
  `;

  Swal.fire({
    title: "Finalizar compra",
    html: formHtml,
    showConfirmButton: false,
    didOpen: () => {
      $("#checkout-form").addEventListener("submit", (e)=>{
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target).entries());
        saveLS(STORAGE.USER, data);

        const order = {
          id: Date.now(),
          items: carrito,
          total: cartTotal(),
          buyer: data,
          createdAt: new Date().toISOString()
        };
        const orders = readLS(STORAGE.ORDERS, []);
        orders.push(order);
        saveLS(STORAGE.ORDERS, orders);

        carrito = {};
        persistCart();
        renderCartDrawerBody();

        Swal.fire({ icon:"success", title:"Compra confirmada", text:`Número de pedido: ${order.id}` });
      });
    }
  });
}

// -------------------- Buscar/Filtrar --------------------
function wireSearch(){
  const input = $("#search");
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    if(!q){ renderProductos(productos); return; }
    const filtered = productos.filter(p =>
      p.nombre.toLowerCase().includes(q) ||
      p.descripcion.toLowerCase().includes(q) ||
      (p.categoria||"").toLowerCase().includes(q)
    );
    renderProductos(filtered);
  });
}

// -------------------- Drawer toggle --------------------
function wireCartToggle(){
  const btn = $("#btn-cart");
  const drawer = $("#cart-drawer");
  btn.addEventListener("click", ()=>{
    const isHidden = drawer.classList.toggle("hidden");
    const expanded = !isHidden;
    drawer.setAttribute("aria-hidden", String(isHidden));
    btn.setAttribute("aria-expanded", String(expanded));
  });
}

function openCart(){
  const drawer = $("#cart-drawer");
  drawer.classList.remove("hidden");
  drawer.setAttribute("aria-hidden", "false");
  $("#btn-cart").setAttribute("aria-expanded", "true");
}

// -------------------- Init --------------------
document.addEventListener("DOMContentLoaded", async () => {
  
  loadCart();

  // Carga asíncrona de productos (JSON)
  try{
    await cargarProductos();
  }catch(e){
    await modal("Error", "No se pudo cargar el catálogo. Reintenta más tarde.", "error");
    productos = [];
  }

  
  renderApp();
  wireSearch();
  wireCartToggle();
});
