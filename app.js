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
  const questionnaireDefs = {
    hypertension:{title:"血壓異常／高血壓問卷",sections:[
      ["基本資料",[{k:"respondent",l:"問卷回答對象",t:"radio",o:["被保險人","要保人（投保豁免附約者）"]},{k:"case_no",l:"受理編號"}]],
      ["疾病狀況",[{k:"diagnosis_date",l:"初次診斷年月",t:"month"},{k:"hospital",l:"就診醫院"},{k:"initial_systolic",l:"當時收縮壓（mmHg）",t:"number"},{k:"initial_diastolic",l:"當時舒張壓（mmHg）",t:"number"},{k:"taking_medicine",l:"是否按時服藥治療中",t:"radio",o:["否","是"]},{k:"treatment_start",l:"開始治療年月",t:"month"},{k:"stopped_medicine",l:"是否已停止服藥",t:"radio",o:["否","是"]},{k:"stop_date",l:"停止使用年月",t:"month"},{k:"visit_frequency",l:"近期門診頻率",t:"radio",o:["一個月","三個月","其他"]},{k:"visit_frequency_other",l:"門診頻率其他說明"},{k:"recent_systolic",l:"最近六個月收縮壓（mmHg）",t:"number"},{k:"recent_diastolic",l:"最近六個月舒張壓（mmHg）",t:"number"},{k:"hypertension_hospitalized",l:"是否曾因高血壓住院",t:"radio",o:["否","是"]},{k:"hypertension_hospital_date",l:"住院年月",t:"month"},{k:"hypertension_hospital_days",l:"住院天數",t:"number"},{k:"hypertension_hospital_name",l:"住院醫院名稱"},{k:"comorbidities",l:"合併病症（可複選）",t:"checks",o:["高血脂／血脂肪","心臟病","腦中風","腎臟病","糖尿病","其他"]},{k:"comorbidities_other",l:"其他合併病症"},{k:"retinopathy",l:"高血壓性眼底網膜病變",t:"radio",o:["否","是"]},{k:"nephropathy",l:"腎病變（蛋白尿）",t:"radio",o:["否","是"]},{k:"complication_visit",l:"曾因高血壓合併症住院或求診",t:"radio",o:["否","是"]},{k:"complication_date",l:"合併症就診年月",t:"month"},{k:"complication_days",l:"住院天數",t:"number"},{k:"complication_hospital",l:"醫院或診所名稱"}]],
      ["其他參考內容",[{k:"exercise",l:"每日至少運動30分鐘",t:"radio",o:["是","否"]},{k:"vegetables",l:"每日均有吃到蔬果",t:"radio",o:["是","否"]},{k:"waist",l:"腰圍狀況",t:"radio",o:["男性未滿90／女性未滿80公分","男性90以上／女性80以上公分"]},{k:"family_history",l:"親戚是否罹患高血壓",t:"radio",o:["否","是"]},{k:"family_relation",l:"家族關係（可複選）",t:"checks",o:["父","母","外祖父母","祖父母","兄弟姊妹","旁系親屬"]},{k:"family_other",l:"旁系親屬或其他說明"},{k:"reply_date",l:"填寫回覆日期",t:"date"},{k:"notes",l:"補充說明",t:"textarea"}]]
    ]},
    hepatitis:{title:"肝炎病毒帶原或肝病問卷",sections:[
      ["基本資料",[{k:"respondent",l:"問卷回答對象",t:"radio",o:["被保險人","要保人（投保豁免附約者）"]},{k:"policy_no",l:"保單號碼（核保後填寫）"}]],
      ["疾病與檢查",[{k:"discovery_date",l:"發現肝炎病毒或肝臟疾病時間"},{k:"diagnosis",l:"醫師診斷（可複選）",t:"checks",o:["B肝帶原","C肝帶原","肝功能異常","慢性B型肝炎","慢性C型肝炎","酒精性肝炎","藥物性肝炎","肝內結石","脂肪肝","肝腫大","肝硬化","肝癌","其他"]},{k:"diagnosis_other",l:"其他診斷"},{k:"hospital",l:"就診醫院名稱及分院"},{k:"got",l:"GOT檢查值"},{k:"gpt",l:"GPT檢查值"},{k:"ggt",l:"γ-GT檢查值"},{k:"afp",l:"甲型胎兒蛋白（α-FP）"},{k:"hbsag",l:"HBsAg（B肝帶原）"},{k:"hbeag",l:"HBeAg（E抗原）"}]],
      ["住院與治療",[{k:"hospitalized",l:"曾否住院治療",t:"radio",o:["否","是"]},{k:"hospitalized_when",l:"住院時間"},{k:"hospital_name",l:"就診醫院",t:"radio",o:["同上","其他"]},{k:"hospital_other",l:"其他醫院"},{k:"treatment",l:"治療方式",t:"checks",o:["不須治療，注意營養和休息","藥物治療","外科手術","其他"]},{k:"treatment_other",l:"其他治療方式"}]],
      ["近期追蹤",[{k:"recent_visit",l:"最近有無求診",t:"radio",o:["無","有"]},{k:"visit_reason",l:"求診原因",t:"checks",o:["定期檢查","拿藥","其他"]},{k:"visit_other",l:"其他求診原因"},{k:"regular_liver_test",l:"有無定期做肝功能檢查",t:"radio",o:["無","有"]},{k:"ultrasound",l:"有無做過腹部超音波",t:"radio",o:["無","有"]},{k:"biopsy",l:"有無做過肝穿刺檢查",t:"radio",o:["無","有"]},{k:"exam_date",l:"檢查時間"},{k:"exam_location",l:"檢查地點"},{k:"exam_normal",l:"上述檢查是否正常",t:"radio",o:["否","是"]},{k:"exam_abnormal_reason",l:"若不正常，原因"},{k:"reply_date",l:"填寫回覆日期",t:"date"},{k:"notes",l:"補充說明",t:"textarea"}]]
    ]},
    diabetes:{title:"血糖異常／糖尿病問卷",sections:[
      ["基本資料",[{k:"respondent",l:"問卷回答對象",t:"radio",o:["被保險人","要保人（投保豁免附約者）"]},{k:"case_no",l:"受理編號"}]],
      ["疾病狀況",[{k:"diagnosis_age",l:"初次診斷年齡",t:"number"},{k:"hospital",l:"就診醫院"},{k:"diagnosis",l:"診斷類型",t:"checks",o:["第一型（胰島素依賴）","第二型（非胰島素依賴）","妊娠性糖尿病","血糖偏高","其他"]},{k:"diagnosis_other",l:"其他診斷"},{k:"treatment",l:"目前治療方式",t:"checks",o:["飲食、運動控制","注射胰島素","口服降血糖藥"]},{k:"insulin_times",l:"胰島素每天次數",t:"number"},{k:"insulin_dose",l:"胰島素劑量"},{k:"oral_medicine",l:"口服降血糖藥藥名"},{k:"fasting_glucose",l:"空腹血糖",t:"radio",o:["≦120 mg/dl","121～140 mg/dl","141～200 mg/dl","≧201 mg/dl"]},{k:"hba1c_date",l:"HbA1C檢查年月",t:"month"},{k:"hba1c",l:"HbA1C結果（%）",t:"number"},{k:"hospitalized",l:"是否曾因糖尿病住院",t:"radio",o:["否","是"]},{k:"hospitalized_times",l:"住院次數",t:"number"},{k:"last_hospital_date",l:"最近一次住院年月",t:"month"},{k:"visit_frequency",l:"近期門診頻率",t:"radio",o:["一個月","三個月","其他"]},{k:"visit_other",l:"其他門診頻率"},{k:"surgery",l:"是否因糖尿病或併發症手術",t:"radio",o:["否","是"]},{k:"surgery_detail",l:"手術說明"}]],
      ["併發症與其他參考內容",[{k:"complications",l:"糖尿病併發症（可複選）",t:"checks",o:["視網膜病變","中風","狹心症","四肢麻木或刺痛","糖尿病性昏迷","傷口久不癒合","腎臟病變","其他"]},{k:"complications_other",l:"其他併發症"},{k:"comorbidities",l:"合併病症（可複選）",t:"checks",o:["增殖性視網膜病變","高血壓","高血脂／血脂肪","腦中風","神經性病變","肢端壞疽","蜂窩組織炎及膿瘍","蛋白尿","腎臟疾病","肺結核","其他"]},{k:"comorbidities_other",l:"其他合併病症"},{k:"other_medicine",l:"是否服用其他病症藥物",t:"radio",o:["否","是"]},{k:"other_medicine_name",l:"藥名"},{k:"exercise",l:"每日至少運動30分鐘",t:"radio",o:["是","否"]},{k:"vegetables",l:"每日均有吃到蔬果",t:"radio",o:["是","否"]},{k:"waist",l:"腰圍狀況",t:"radio",o:["男性未滿90／女性未滿80公分","男性90以上／女性80以上公分"]},{k:"family_history",l:"親戚是否罹患糖尿病",t:"radio",o:["否","是"]},{k:"family_relation",l:"家族關係（可複選）",t:"checks",o:["父","母","外祖父母","祖父母","兄弟姊妹","旁系親屬"]},{k:"family_other",l:"旁系親屬或其他說明"},{k:"reply_date",l:"填寫回覆日期",t:"date"},{k:"notes",l:"補充說明",t:"textarea"}]]
    ]},
    financial:{title:"財務狀況告知書",sections:[
      ["基本資料與投保目的",[{k:"applicant_name",l:"要保人姓名"},{k:"insured_name",l:"被保險人姓名"},{k:"insured_national_id",l:"被保險人身分證字號"},{k:"purpose",l:"投保目的",t:"checks",o:["保障","子女教育經費","退休規劃","房屋貸款","其他"]},{k:"purpose_other",l:"其他投保目的"},{k:"premium_source",l:"保費來源",t:"checks",o:["薪資","退休金","閒置資金","投資收益","租金收入","貸款（含保單借款）","保險單解約金","其他"]},{k:"premium_source_other",l:"其他保費來源"}]],
      ["主要經濟來源者資料",[{k:"source_person",l:"資料填寫對象",t:"radio",o:["要保人","主要經濟來源者"]},{k:"source_relation",l:"與被保險人關係",t:"radio",o:["配偶","父母","子女","祖孫","其他"]},{k:"source_relation_other",l:"其他關係"},{k:"source_name",l:"姓名"},{k:"source_national_id",l:"身分證字號"},{k:"source_company",l:"任職公司名稱／營業項目"},{k:"source_job",l:"職稱／工作內容"},{k:"source_years",l:"工作年資（年）",t:"number"},{k:"source_shareholder",l:"是否為公司股東",t:"radio",o:["是","否"]},{k:"source_share_percent",l:"持股比例（%）",t:"number"},{k:"source_revenue",l:"過去三年平均營業收入（萬元）",t:"number"},{k:"source_profit",l:"過去三年平均稅前利潤（萬元）",t:"number"},{k:"source_assets",l:"公司總資產（萬元）",t:"number"},{k:"source_liabilities",l:"公司負債總額（萬元）",t:"number"}]],
      ["要保人財務狀況",[{k:"applicant_job_income",l:"工作年收入（萬元）",t:"number"},{k:"applicant_other_income",l:"其他年收入（萬元）",t:"number"},{k:"applicant_family_income",l:"家庭年收入（萬元）",t:"number"},{k:"applicant_banks",l:"往來銀行"},{k:"applicant_deposit",l:"存款總額（萬元）",t:"number"},{k:"applicant_stocks",l:"股票／基金／債券約（萬元）",t:"number"},{k:"applicant_realestate1_type",l:"不動產一類型",t:"checks",o:["土地","大樓","公寓","透天","其他"]},{k:"applicant_realestate1_address",l:"不動產一地址"},{k:"applicant_realestate1_detail",l:"不動產一屋齡／坪數／市價（年／坪／萬元）"},{k:"applicant_realestate2_type",l:"不動產二類型",t:"checks",o:["土地","大樓","公寓","透天","其他"]},{k:"applicant_realestate2_address",l:"不動產二地址"},{k:"applicant_realestate2_detail",l:"不動產二屋齡／坪數／市價（年／坪／萬元）"},{k:"applicant_house_loan",l:"房屋貸款（萬元）",t:"number"},{k:"applicant_policy_loan",l:"保險單借款（萬元）",t:"number"},{k:"applicant_other_loan",l:"其他貸款（萬元）",t:"number"},{k:"applicant_loan_reason",l:"借款原因",t:"textarea"}]],
      ["被保險人財務狀況",[{k:"insured_company",l:"任職公司名稱／營業項目"},{k:"insured_job",l:"職稱／工作內容"},{k:"insured_years",l:"工作年資（年）",t:"number"},{k:"insured_shareholder",l:"是否為公司股東",t:"radio",o:["是","否"]},{k:"insured_share_percent",l:"持股比例（%）",t:"number"},{k:"insured_revenue",l:"過去三年平均營業收入（萬元）",t:"number"},{k:"insured_profit",l:"過去三年平均稅前利潤（萬元）",t:"number"},{k:"insured_assets",l:"公司總資產（萬元）",t:"number"},{k:"insured_liabilities",l:"公司負債總額（萬元）",t:"number"},{k:"insured_job_income",l:"工作年收入（萬元）",t:"number"},{k:"insured_other_income",l:"其他年收入（萬元）",t:"number"},{k:"insured_family_income",l:"家庭年收入（萬元）",t:"number"},{k:"insured_banks",l:"往來銀行"},{k:"insured_deposit",l:"存款總額（萬元）",t:"number"},{k:"insured_stocks",l:"股票／基金／債券約（萬元）",t:"number"},{k:"insured_realestate1_type",l:"不動產一類型",t:"checks",o:["土地","大樓","公寓","透天","其他"]},{k:"insured_realestate1_address",l:"不動產一地址"},{k:"insured_realestate1_detail",l:"不動產一屋齡／坪數／市價（年／坪／萬元）"},{k:"insured_realestate2_type",l:"不動產二類型",t:"checks",o:["土地","大樓","公寓","透天","其他"]},{k:"insured_realestate2_address",l:"不動產二地址"},{k:"insured_realestate2_detail",l:"不動產二屋齡／坪數／市價（年／坪／萬元）"},{k:"insured_house_loan",l:"房屋貸款（萬元）",t:"number"},{k:"insured_policy_loan",l:"保險單借款（萬元）",t:"number"},{k:"insured_other_loan",l:"其他貸款（萬元）",t:"number"},{k:"insured_loan_reason",l:"借款原因",t:"textarea"},{k:"reply_date",l:"填寫日期",t:"date"},{k:"notes",l:"補充說明",t:"textarea"}]]
    ]}
  };
  let activeQuestionnaire = null;
  function renderQuestionnaire(def, values={}) {
    const host=$("questionnaireFields"); host.innerHTML="";
    def.sections.forEach(([section,fields])=>{
      const heading=document.createElement("div"); heading.className="form-section"; heading.textContent=section; host.appendChild(heading);
      fields.forEach(f=>{
        const wrap=document.createElement("label"); wrap.className=(f.t==="textarea"?"full":""); wrap.textContent=f.l;
        let input;
        if(f.t==="checks"){
          input=document.createElement("div"); input.className="field-checks";
          (f.o||[]).forEach(opt=>{const lab=document.createElement("label");const cb=document.createElement("input");cb.type="checkbox";cb.name=f.k;cb.value=opt;cb.checked=Array.isArray(values[f.k])&&values[f.k].includes(opt);lab.append(cb,document.createTextNode(opt));input.appendChild(lab);});
        } else if(f.t==="radio"){
          input=document.createElement("div");input.className="field-checks";
          (f.o||[]).forEach(opt=>{const lab=document.createElement("label");const rb=document.createElement("input");rb.type="radio";rb.name=f.k;rb.value=opt;rb.checked=values[f.k]===opt;lab.append(rb,document.createTextNode(opt));input.appendChild(lab);});
        } else if(f.t==="textarea") {input=document.createElement("textarea");input.rows=3;input.value=values[f.k]||"";}
        else {input=document.createElement("input");input.type=f.t||"text";input.value=values[f.k]||"";}
        if(f.t!=="checks"&&f.t!=="radio") input.name=f.k;
        wrap.appendChild(input);host.appendChild(wrap);
      });
    });
  }
  async function openQuestionnaire(type) {
    const def=questionnaireDefs[type]; if(!def||!selectedCustomer)return;
    activeQuestionnaire=type; $("questionnaireTitle").textContent=def.title; $("questionnaireCustomer").textContent=`客戶：${selectedCustomer.name}`; message("questionnaireMessage","正在載入...");
    const {data,error}=await supabase.from("customer_questionnaires").select("answers,status").eq("customer_id",selectedCustomer.id).eq("form_type",type).maybeSingle();
    if(error){message("questionnaireMessage",`讀取失敗：${error.message}`,"error");return;}
    const answers={...(data?.answers||{})}; if(type==="financial"){answers.applicant_name=answers.applicant_name||selectedCustomer.name||"";answers.insured_name=answers.insured_name||selectedCustomer.name||"";answers.insured_national_id=answers.insured_national_id||selectedCustomer.national_id||"";} renderQuestionnaire(def,answers); message("questionnaireMessage",data?.status==="completed"?"目前狀態：已完成（可繼續修改）":data?"目前狀態：填寫中":"尚未填寫，可先填部分資料再儲存"); $("questionnaireDialog").showModal();
  }
  async function saveQuestionnaire(e) {
    e.preventDefault(); if(!activeQuestionnaire||!selectedCustomer)return;
    const answers={}; $("questionnaireFields").querySelectorAll("input,textarea").forEach(el=>{
      if(!el.name)return;
      if(el.type==="checkbox"){if(!answers[el.name])answers[el.name]=[];if(el.checked)answers[el.name].push(el.value);}
      else if(el.type==="radio"){if(el.checked)answers[el.name]=el.value;}
      else answers[el.name]=el.value;
    });
    const status=Object.values(answers).some(v=>Array.isArray(v)?v.length>0:String(v||"").trim()!=="")?"in_progress":"empty";
    $("saveQuestionnaireBtn").disabled=true;message("questionnaireMessage","正在儲存...");
    try{const{error}=await supabase.from("customer_questionnaires").upsert({customer_id:selectedCustomer.id,form_type:activeQuestionnaire,answers,status},{onConflict:"customer_id,form_type"});if(error)throw error;message("questionnaireMessage","已儲存。可隨時返回修改。","success");toast("問卷資料已儲存");}
    catch(err){message("questionnaireMessage",`儲存失敗：${err.message}`,"error");}
    finally{$("saveQuestionnaireBtn").disabled=false;}
  }

  function openDetails(id) {
    selectedCustomer = customers.find(c=>c.id===id); if(!selectedCustomer) return; const c=selectedCustomer;
    $("detailName").textContent=c.name;
    const maskedId = c.national_id ? (c.national_id.length > 4 ? "＊".repeat(c.national_id.length - 4) + c.national_id.slice(-4) : "＊".repeat(c.national_id.length)) : "—";
    const rows=[["身分證字號／居留證號",maskedId],["手機",c.phone],["出生年月日",dateText(c.date_of_birth)],["職業",c.occupation],["備註",c.notes],["家庭戶",householdName(c.household_id)],["家庭關係",c.family_relation],["建立日期",dateText(c.created_at.slice(0,10))]];
    const b=c.bank_records?.[0], a=c.app_records?.[0]; if(b) rows.push(["銀行名稱",b.bank_name],["帳號識別",b.account_identifier],["網銀狀態",b.status]); if(a) rows.push(["App 名稱",a.app_name],["App 帳號識別",a.account_identifier],["App 狀態",a.status]);
    $("detailContent").innerHTML=`<div class="detail-grid">${rows.map(([k,v])=>`<div class="detail-row"><span>${esc(k)}</span><strong>${esc(v||"—")}</strong></div>`).join("")}</div>`;
    $("detailContent").innerHTML += `<h3 style="margin-top:20px">問卷與財務資料</h3><div class="questionnaire-actions"><button class="button secondary" data-questionnaire="hypertension">血壓異常／高血壓問卷</button><button class="button secondary" data-questionnaire="hepatitis">肝炎問卷</button><button class="button secondary" data-questionnaire="diabetes">血糖異常／糖尿病問卷</button><button class="button secondary" data-questionnaire="financial">財務狀況告知書</button></div>`;
    $("detailContent").querySelectorAll("[data-questionnaire]").forEach(btn=>btn.addEventListener("click",()=>openQuestionnaire(btn.dataset.questionnaire)));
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
  $("closeQuestionnaireBtn").addEventListener("click",()=>$("questionnaireDialog").close()); $("cancelQuestionnaireBtn").addEventListener("click",()=>$("questionnaireDialog").close()); $("questionnaireForm").addEventListener("submit",saveQuestionnaire);
  $("closeDetailBtn").addEventListener("click",()=>detailDialog.close()); $("editFromDetailBtn").addEventListener("click",()=>{const c=selectedCustomer;detailDialog.close();fillCustomerForm(c);}); $("deleteCustomerBtn").addEventListener("click",deleteCustomer);
  $("bankEnabled").addEventListener("change",e=>$("bankFields").classList.toggle("hidden",!e.target.checked)); $("appEnabled").addEventListener("change",e=>$("appFields").classList.toggle("hidden",!e.target.checked));
  $("createHouseholdBtn").addEventListener("click",()=>{ $("householdForm").reset(); message("householdMessage",""); householdDialog.showModal(); });
  $("closeHouseholdDialogBtn").addEventListener("click",()=>householdDialog.close()); $("cancelHouseholdBtn").addEventListener("click",()=>householdDialog.close()); $("householdForm").addEventListener("submit",createHousehold);
  $("showHouseholdsBtn").addEventListener("click",()=>$("householdSection").classList.toggle("hidden")); $("closeHouseholdsBtn").addEventListener("click",()=>$("householdSection").classList.add("hidden"));
  if(!configured || !window.supabase) message("authMessage","尚未設定 Supabase。請先確認 config.js 與資料庫 SQL。","error");
  else { supabase=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}); supabase.auth.getSession().then(({data})=>showSession(data.session)); supabase.auth.onAuthStateChange((event,session)=>{if(["SIGNED_IN","SIGNED_OUT","TOKEN_REFRESHED"].includes(event)) showSession(session);}); }
  if("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
})();
