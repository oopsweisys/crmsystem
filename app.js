(() => {
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.startsWith("YOUR_") && !cfg.SUPABASE_ANON_KEY.startsWith("YOUR_");
  const $ = id => document.getElementById(id);
  const authPanel = $("authPanel"), appPanel = $("appPanel");
  const customerDialog = $("customerDialog"), detailDialog = $("detailDialog"), householdDialog = $("householdDialog");
  let supabase = null, authMode = "login", customers = [], households = [], selectedCustomer = null;
  function message(id, text, kind = "") { const el = $(id); if (el) { el.textContent = text; el.className = `message ${kind}`; } }
  function toast(text) { const el = $("toast"); el.textContent = text; el.classList.add("show"); setTimeout(() => el.classList.remove("show"), 2800); }
  function esc(v = "") { return String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function dateText(v) { return v ? new Date(v + (v.length === 10 ? "T00:00:00" : "")).toLocaleDateString("zh-TW") : "—"; }
  function setMode(mode) {
    authMode = mode; $("loginTab").classList.toggle("active", mode === "login"); $("signupTab").classList.toggle("active", mode === "signup");
    $("authTitle").textContent = mode === "login" ? "登入帳號" : "建立新帳號";
    $("authSubmit").textContent = mode === "login" ? "登入" : "註冊並寄送驗證信";
    $("authPassword").autocomplete = mode === "login" ? "current-password" : "new-password"; message("authMessage", "");
  }
  async function showSession(session) {
    const yes = !!session; authPanel.classList.toggle("hidden", yes); appPanel.classList.toggle("hidden", !yes);
    $("logoutBtn").classList.toggle("hidden", !yes);
    if (yes) { $("signedInAs").textContent = `登入帳號：${session.user.email}`; await loadAll(); }
    else { customers = []; households = []; renderCustomers(); renderHouseholds(); }
  }
  async function loadAll() {
    message("listMessage", "正在載入...");
    const [cRes, hRes] = await Promise.all([
      supabase.from("customers").select("id,name,national_id,phone,date_of_birth,occupation,notes,created_at,household_id,family_relation,bank_records(id,bank_name,account_identifier,status),app_records(id,app_name,account_identifier,status)").order("created_at", {ascending:false}),
      supabase.from("households").select("id,name,created_at").order("created_at", {ascending:false})
    ]);
    if (cRes.error) { message("listMessage", `客戶載入失敗：${cRes.error.message}`, "error"); return; }
    if (hRes.error) { message("listMessage", `家庭戶載入失敗：${hRes.error.message}。請先執行家庭歸戶 SQL。`, "error"); return; }
    customers = cRes.data || []; households = hRes.data || []; renderHouseholds(); renderCustomers();
    message("listMessage", customers.length ? "" : "目前還沒有客戶，請新增第一位客戶。");
  }
  function householdName(id) { return households.find(h => h.id === id)?.name || "未歸戶"; }
  function renderHouseholds() {
    $("householdCount").textContent = households.length;
    $("householdList").innerHTML = households.map(h => {
      const members = customers.filter(c => c.household_id === h.id);
      return `<div class="customer-card household-card"><span class="avatar">家</span><span class="customer-main"><strong>${esc(h.name)}</strong><small>${members.length} 位成員：${esc(members.map(m=>m.name).join("、") || "尚無成員")}</small></span><span class="card-date">${dateText(h.created_at.slice(0,10))}</span></div>`;
    }).join("") || '<p class="muted">目前尚未建立家庭戶。</p>';
    const select = $("customerHousehold");
    if (select) select.innerHTML = '<option value="">未歸戶（個人客戶）</option>' + households.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join("");
  }
  function renderCustomers() {
    const q = $("searchInput").value.trim().toLowerCase();
    const filtered = customers.filter(c => [c.name,c.phone,c.notes,c.occupation,householdName(c.household_id)].join(" ").toLowerCase().includes(q));
    $("customerCount").textContent = customers.length;
    const now = new Date();
    $("monthCount").textContent = customers.filter(c => { const d = new Date(c.created_at); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); }).length;
    $("customerList").innerHTML = filtered.map(c => {
      const tags = [householdName(c.household_id), c.family_relation || ""].filter(Boolean).join("・");
      const services = [];
      if (c.bank_records?.length) services.push(`網銀：${c.bank_records.map(x=>x.status).join("、")}`);
      if (c.app_records?.length) services.push(`App：${c.app_records.map(x=>x.status).join("、")}`);
      return `<button class="customer-card" data-id="${c.id}"><span class="avatar">${esc(c.name.slice(0,1))}</span><span class="customer-main"><strong>${esc(c.name)}</strong><small>${esc(c.phone || "未填電話")}　｜　${esc(tags)}</small><small>${esc(services.join("｜") || "尚未設定選填服務")}</small></span><span class="card-date">${dateText(c.created_at.slice(0,10))}</span><span class="chevron">›</span></button>`;
    }).join("");
    $("customerList").querySelectorAll("[data-id]").forEach(el => el.addEventListener("click", () => openDetails(el.dataset.id)));
  }
  function resetCustomerForm() {
    $("customerForm").reset(); $("customerId").value = ""; $("bankFields").classList.add("hidden"); $("appFields").classList.add("hidden");
    $("dialogTitle").textContent = "新增客戶"; $("customerHousehold").value = ""; $("customerRelation").value = "戶長"; message("formMessage", "");
  }
  function openNewCustomer(householdId = "") {
    resetCustomerForm(); $("customerHousehold").value = householdId; $("customerRelation").value = householdId ? "其他" : "戶長"; customerDialog.showModal();
  }
  function fillCustomerForm(c) {
    resetCustomerForm(); $("customerId").value = c.id; $("dialogTitle").textContent = "編輯客戶";
    $("customerName").value = c.name || ""; $("customerNationalId").value = c.national_id || ""; $("customerPhone").value = c.phone || ""; $("customerDob").value = c.date_of_birth || "";
    $("customerOccupation").value = c.occupation || ""; $("customerNotes").value = c.notes || "";
    $("customerHousehold").value = c.household_id || ""; $("customerRelation").value = c.family_relation || "其他";
    const b = c.bank_records?.[0]; if (b) { $("bankEnabled").checked = true; $("bankFields").classList.remove("hidden"); $("bankName").value = b.bank_name || ""; $("bankIdentifier").value = b.account_identifier || ""; $("bankStatus").value = b.status; }
    const a = c.app_records?.[0]; if (a) { $("appEnabled").checked = true; $("appFields").classList.remove("hidden"); $("appName").value = a.app_name || ""; $("appIdentifier").value = a.account_identifier || ""; $("appStatus").value = a.status; }
    customerDialog.showModal();
  }
  async function saveOptional(table, customerId, enabled, payload) {
    const {error:de} = await supabase.from(table).delete().eq("customer_id", customerId); if (de) throw de;
    if (enabled && Object.values(payload).some(v => v && v !== "未處理")) { const {error} = await supabase.from(table).insert({customer_id:customerId,...payload}); if (error) throw error; }
  }
  async function saveCustomer(e) {
    e.preventDefault(); const id = $("customerId").value;
    const nationalId = $("customerNationalId").value.trim().toUpperCase();
    if (nationalId && !/^[A-Z0-9-]{8,20}$/.test(nationalId)) return message("formMessage","身分證字號／居留證號格式不正確，請確認後再輸入。","error");
    const payload = {name:$("customerName").value.trim(),national_id:nationalId||null,phone:$("customerPhone").value.trim()||null,date_of_birth:$("customerDob").value||null,occupation:$("customerOccupation").value.trim()||null,notes:$("customerNotes").value.trim()||null,household_id:$("customerHousehold").value||null,family_relation:$("customerHousehold").value?$("customerRelation").value:null};
    if (!payload.name) return message("formMessage","請輸入客戶姓名。","error");
    $("saveCustomerBtn").disabled = true; message("formMessage","正在儲存...");
    try {
      let cid = id;
      if (id) { const {error} = await supabase.from("customers").update(payload).eq("id",id); if(error) throw error; }
      else { const {data,error} = await supabase.from("customers").insert(payload).select("id").single(); if(error) throw error; cid=data.id; }
      await saveOptional("bank_records",cid,$("bankEnabled").checked,{bank_name:$("bankName").value.trim()||null,account_identifier:$("bankIdentifier").value.trim()||null,status:$("bankStatus").value});
      await saveOptional("app_records",cid,$("appEnabled").checked,{app_name:$("appName").value.trim()||null,account_identifier:$("appIdentifier").value.trim()||null,status:$("appStatus").value});
      customerDialog.close(); await loadAll(); toast(id?"客戶資料已更新":"客戶已新增");
    } catch(err) { message("formMessage",`儲存失敗：${err.message}`,"error"); }
    finally { $("saveCustomerBtn").disabled = false; }
  }
  async function createHousehold(e) {
    e.preventDefault(); const name = $("householdName").value.trim(); if(!name) return;
    $("saveHouseholdBtn").disabled = true; message("householdMessage","正在建立...");
    try {
      const {error} = await supabase.from("households").insert({name}); if(error) throw error;
      householdDialog.close(); $("householdForm").reset(); await loadAll(); $("householdSection").classList.remove("hidden"); toast("家庭戶已建立，接著可新增成員或歸入既有客戶。");
    } catch(err) { message("householdMessage",`建立失敗：${err.message}`,"error"); }
    finally { $("saveHouseholdBtn").disabled = false; }
  }
  function openDetails(id) {
    selectedCustomer = customers.find(c=>c.id===id); if(!selectedCustomer) return; const c=selectedCustomer;
    $("detailName").textContent=c.name;
    const maskedId = c.national_id ? (c.national_id.length > 4 ? "＊".repeat(c.national_id.length - 4) + c.national_id.slice(-4) : "＊".repeat(c.national_id.length)) : "—";
    const rows=[["身分證字號／居留證號",maskedId],["手機",c.phone],["出生年月日",dateText(c.date_of_birth)],["職業",c.occupation],["備註",c.notes],["家庭戶",householdName(c.household_id)],["家庭關係",c.family_relation],["建立日期",dateText(c.created_at.slice(0,10))]];
    const b=c.bank_records?.[0], a=c.app_records?.[0]; if(b) rows.push(["銀行名稱",b.bank_name],["帳號識別",b.account_identifier],["網銀狀態",b.status]); if(a) rows.push(["App 名稱",a.app_name],["App 帳號識別",a.account_identifier],["App 狀態",a.status]);
    $("detailContent").innerHTML=`<div class="detail-grid">${rows.map(([k,v])=>`<div class="detail-row"><span>${esc(k)}</span><strong>${esc(v||"—")}</strong></div>`).join("")}</div>`;
    detailDialog.showModal();
  }
  async function deleteCustomer() {
    if(!selectedCustomer || !confirm(`確定刪除「${selectedCustomer.name}」？此動作無法復原。`)) return;
    const {error}=await supabase.from("customers").delete().eq("id",selectedCustomer.id); if(error) return toast(`刪除失敗：${error.message}`);
    detailDialog.close(); selectedCustomer=null; await loadAll(); toast("客戶已刪除");
  }
  $("loginTab").addEventListener("click",()=>setMode("login")); $("signupTab").addEventListener("click",()=>setMode("signup"));
  $("authForm").addEventListener("submit",async e=>{e.preventDefault();if(!supabase)return;const email=$("authEmail").value.trim(),password=$("authPassword").value;$("authSubmit").disabled=true;try{if(authMode==="signup"){const{data,error}=await supabase.auth.signUp({email,password});if(error)throw error;if(data.session){message("authMessage","註冊成功，已登入。","success");await showSession(data.session);}else message("authMessage","註冊成功。請至電子郵件收取驗證信，完成驗證後再登入。","success");}else{const{data,error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;await showSession(data.session);}}catch(err){message("authMessage",err.message,"error");}finally{$("authSubmit").disabled=false;}});
  $("logoutBtn").addEventListener("click",async()=>{const{error}=await supabase.auth.signOut();if(error)toast(error.message);else await showSession(null);});
  $("addCustomerBtn").addEventListener("click",()=>openNewCustomer()); $("refreshBtn").addEventListener("click",loadAll); $("searchInput").addEventListener("input",renderCustomers);
  $("customerForm").addEventListener("submit",saveCustomer); $("closeDialogBtn").addEventListener("click",()=>customerDialog.close()); $("cancelBtn").addEventListener("click",()=>customerDialog.close());
  $("closeDetailBtn").addEventListener("click",()=>detailDialog.close()); $("editFromDetailBtn").addEventListener("click",()=>{const c=selectedCustomer;detailDialog.close();fillCustomerForm(c);}); $("deleteCustomerBtn").addEventListener("click",deleteCustomer);
  $("bankEnabled").addEventListener("change",e=>$("bankFields").classList.toggle("hidden",!e.target.checked)); $("appEnabled").addEventListener("change",e=>$("appFields").classList.toggle("hidden",!e.target.checked));
  $("createHouseholdBtn").addEventListener("click",()=>{ $("householdForm").reset(); message("householdMessage",""); householdDialog.showModal(); });
  $("closeHouseholdDialogBtn").addEventListener("click",()=>householdDialog.close()); $("cancelHouseholdBtn").addEventListener("click",()=>householdDialog.close()); $("householdForm").addEventListener("submit",createHousehold);
  $("showHouseholdsBtn").addEventListener("click",()=>$("householdSection").classList.toggle("hidden")); $("closeHouseholdsBtn").addEventListener("click",()=>$("householdSection").classList.add("hidden"));
  if(!configured || !window.supabase) message("authMessage","尚未設定 Supabase。請先確認 config.js 與資料庫 SQL。","error");
  else { supabase=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}); supabase.auth.getSession().then(({data})=>showSession(data.session)); supabase.auth.onAuthStateChange((event,session)=>{if(["SIGNED_IN","SIGNED_OUT","TOKEN_REFRESHED"].includes(event)) showSession(session);}); }
  if("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
})();
