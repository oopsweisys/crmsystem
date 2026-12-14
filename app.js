(() => {
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.startsWith("YOUR_") && !cfg.SUPABASE_ANON_KEY.startsWith("YOUR_");
  const $ = (id) => document.getElementById(id);
  const authPanel = $("authPanel"), appPanel = $("appPanel");
  const customerDialog = $("customerDialog"), detailDialog = $("detailDialog");
  let supabase = null, authMode = "login", customers = [], selectedCustomer = null;

  function message(id, text, kind = "") {
    const el = $(id); el.textContent = text; el.className = `message ${kind}`;
  }
  function toast(text) {
    const el = $("toast"); el.textContent = text; el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2800);
  }
  function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function dateText(value) {
    if (!value) return "—";
    return new Date(value + (value.length === 10 ? "T00:00:00" : "")).toLocaleDateString("zh-TW");
  }
  function setMode(mode) {
    authMode = mode;
    $("loginTab").classList.toggle("active", mode === "login");
    $("signupTab").classList.toggle("active", mode === "signup");
    $("authTitle").textContent = mode === "login" ? "登入帳號" : "建立新帳號";
    $("authSubmit").textContent = mode === "login" ? "登入" : "註冊並寄送驗證信";
    $("authPassword").autocomplete = mode === "login" ? "current-password" : "new-password";
    message("authMessage", "");
  }
  async function showSession(session) {
    const signedIn = !!session;
    authPanel.classList.toggle("hidden", signedIn);
    appPanel.classList.toggle("hidden", !signedIn);
    $("logoutBtn").classList.toggle("hidden", !signedIn);
    if (signedIn) {
      $("signedInAs").textContent = `登入帳號：${session.user.email}`;
      await loadCustomers();
    } else {
      customers = []; renderCustomers();
    }
  }
  async function loadCustomers() {
    message("listMessage", "正在載入...");
    const { data, error } = await supabase.from("customers")
      .select("id, name, phone, date_of_birth, occupation, notes, created_at, bank_records(id, bank_name, account_identifier, status), app_records(id, app_name, account_identifier, status)")
      .order("created_at", { ascending: false });
    if (error) {
      message("listMessage", `載入失敗：${error.message}`, "error");
      return;
    }
    customers = data || [];
    renderCustomers();
    message("listMessage", customers.length ? "" : "目前還沒有客戶，請新增第一位客戶。");
  }
  function renderCustomers() {
    const q = $("searchInput").value.trim().toLowerCase();
    const filtered = customers.filter(c => [c.name,c.phone,c.notes,c.occupation].join(" ").toLowerCase().includes(q));
    $("customerCount").textContent = customers.length;
    const now = new Date();
    $("monthCount").textContent = customers.filter(c => {
      const d = new Date(c.created_at);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
    $("customerList").innerHTML = filtered.map(c => {
      const services = [];
      if (c.bank_records?.length) services.push(`網銀：${c.bank_records.map(x => x.status).join("、")}`);
      if (c.app_records?.length) services.push(`App：${c.app_records.map(x => x.status).join("、")}`);
      return `<button class="customer-card" data-id="${c.id}">
        <span class="avatar">${escapeHtml(c.name.slice(0,1))}</span>
        <span class="customer-main"><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(c.phone || "未填電話")}</small><small>${escapeHtml(services.join("｜") || "尚未設定選填服務")}</small></span>
        <span class="card-date">${dateText(c.created_at.slice(0,10))}</span>
        <span class="chevron">›</span>
      </button>`;
    }).join("");
    $("customerList").querySelectorAll("[data-id]").forEach(el => el.addEventListener("click", () => openDetails(el.dataset.id)));
  }
  function resetCustomerForm() {
    $("customerForm").reset();
    $("customerId").value = "";
    $("bankFields").classList.add("hidden");
    $("appFields").classList.add("hidden");
    $("dialogTitle").textContent = "新增客戶";
    message("formMessage", "");
  }
  function openNewCustomer() {
    resetCustomerForm();
    customerDialog.showModal();
  }
  function fillCustomerForm(c) {
    resetCustomerForm();
    $("customerId").value = c.id;
    $("dialogTitle").textContent = "編輯客戶";
    $("customerName").value = c.name || "";
    $("customerPhone").value = c.phone || "";
    $("customerDob").value = c.date_of_birth || "";
    $("customerOccupation").value = c.occupation || "";
    $("customerNotes").value = c.notes || "";
    const b = c.bank_records?.[0];
    if (b) {
      $("bankEnabled").checked = true; $("bankFields").classList.remove("hidden");
      $("bankName").value = b.bank_name || ""; $("bankIdentifier").value = b.account_identifier || ""; $("bankStatus").value = b.status;
    }
    const a = c.app_records?.[0];
    if (a) {
      $("appEnabled").checked = true; $("appFields").classList.remove("hidden");
      $("appName").value = a.app_name || ""; $("appIdentifier").value = a.account_identifier || ""; $("appStatus").value = a.status;
    }
    customerDialog.showModal();
  }
  async function saveOptionalRecord(table, customerId, enabled, payload) {
    const { error: delError } = await supabase.from(table).delete().eq("customer_id", customerId);
    if (delError) throw delError;
    if (enabled && (payload.bank_name || payload.app_name || payload.account_identifier || payload.status)) {
      const { error } = await supabase.from(table).insert({ customer_id: customerId, ...payload });
      if (error) throw error;
    }
  }
  async function saveCustomer(event) {
    event.preventDefault();
    const id = $("customerId").value;
    const payload = {
      name: $("customerName").value.trim(),
      phone: $("customerPhone").value.trim() || null,
      date_of_birth: $("customerDob").value || null,
      occupation: $("customerOccupation").value.trim() || null,
      notes: $("customerNotes").value.trim() || null
    };
    if (!payload.name) return message("formMessage", "請輸入客戶姓名。", "error");
    $("saveCustomerBtn").disabled = true;
    message("formMessage", "正在儲存...");
    try {
      let customerId = id;
      if (id) {
        const { error } = await supabase.from("customers").update(payload).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("customers").insert(payload).select("id").single();
        if (error) throw error;
        customerId = data.id;
      }
      await saveOptionalRecord("bank_records", customerId, $("bankEnabled").checked, {
        bank_name: $("bankName").value.trim() || null,
        account_identifier: $("bankIdentifier").value.trim() || null,
        status: $("bankStatus").value
      });
      await saveOptionalRecord("app_records", customerId, $("appEnabled").checked, {
        app_name: $("appName").value.trim() || null,
        account_identifier: $("appIdentifier").value.trim() || null,
        status: $("appStatus").value
      });
      customerDialog.close();
      await loadCustomers();
      toast(id ? "客戶資料已更新" : "客戶已新增");
    } catch (err) {
      message("formMessage", `儲存失敗：${err.message}`, "error");
    } finally {
      $("saveCustomerBtn").disabled = false;
    }
  }
  function openDetails(id) {
    selectedCustomer = customers.find(c => c.id === id);
    if (!selectedCustomer) return;
    const c = selectedCustomer;
    $("detailName").textContent = c.name;
    const rows = [
      ["手機", c.phone], ["出生年月日", dateText(c.date_of_birth)],
      ["職業", c.occupation], ["備註", c.notes],
      ["建立日期", dateText(c.created_at.slice(0,10))]
    ];
    const bank = c.bank_records?.[0], app = c.app_records?.[0];
    if (bank) rows.push(["銀行名稱", bank.bank_name], ["帳號識別", bank.account_identifier], ["網銀狀態", bank.status]);
    if (app) rows.push(["App 名稱", app.app_name], ["App 帳號識別", app.account_identifier], ["App 狀態", app.status]);
    $("detailContent").innerHTML = `<div class="detail-grid">${rows.map(([k,v]) => `<div class="detail-row"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v || "—")}</strong></div>`).join("")}</div>`;
    detailDialog.showModal();
  }
  async function deleteCustomer() {
    if (!selectedCustomer) return;
    if (!confirm(`確定刪除「${selectedCustomer.name}」？此動作無法復原。`)) return;
    const { error } = await supabase.from("customers").delete().eq("id", selectedCustomer.id);
    if (error) return toast(`刪除失敗：${error.message}`);
    detailDialog.close(); selectedCustomer = null;
    await loadCustomers(); toast("客戶已刪除");
  }

  $("loginTab").addEventListener("click", () => setMode("login"));
  $("signupTab").addEventListener("click", () => setMode("signup"));
  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!supabase) return;
    const email = $("authEmail").value.trim(), password = $("authPassword").value;
    $("authSubmit").disabled = true;
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          message("authMessage", "註冊成功，已登入。", "success");
          await showSession(data.session);
        } else {
          message("authMessage", "註冊成功。請至電子郵件收取驗證信，完成驗證後再登入。", "success");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await showSession(data.session);
      }
    } catch (err) { message("authMessage", err.message, "error"); }
    finally { $("authSubmit").disabled = false; }
  });
  $("logoutBtn").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast(error.message); else await showSession(null);
  });
  $("addCustomerBtn").addEventListener("click", openNewCustomer);
  $("refreshBtn").addEventListener("click", loadCustomers);
  $("searchInput").addEventListener("input", renderCustomers);
  $("customerForm").addEventListener("submit", saveCustomer);
  $("closeDialogBtn").addEventListener("click", () => customerDialog.close());
  $("cancelBtn").addEventListener("click", () => customerDialog.close());
  $("closeDetailBtn").addEventListener("click", () => detailDialog.close());
  $("editFromDetailBtn").addEventListener("click", () => { const c = selectedCustomer; detailDialog.close(); fillCustomerForm(c); });
  $("deleteCustomerBtn").addEventListener("click", deleteCustomer);
  $("bankEnabled").addEventListener("change", e => $("bankFields").classList.toggle("hidden", !e.target.checked));
  $("appEnabled").addEventListener("change", e => $("appFields").classList.toggle("hidden", !e.target.checked));

  if (!configured || !window.supabase) {
    message("authMessage", "尚未設定 Supabase。請先依 README 設定 config.js 並執行資料庫 SQL。", "error");
  } else {
    supabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    supabase.auth.getSession().then(({ data }) => showSession(data.session));
    supabase.auth.onAuthStateChange((_event, session) => {
      if (_event === "SIGNED_IN" || _event === "SIGNED_OUT" || _event === "TOKEN_REFRESHED") showSession(session);
    });
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();
