# 客戶資料管理系統 — 第一階段

## 第一階段功能
- 電子郵件註冊、登入、登出（註冊驗證由 Supabase Auth 管理）
- 每個帳號只能管理自己的客戶
- 客戶新增、查看、編輯、刪除、搜尋
- 網銀辦理紀錄：銀行名稱、識別資訊（建議末四碼）、辦理狀態
- App 辦理紀錄：App 名稱、帳號識別、辦理狀態
- 手機與桌面響應式介面、PWA 外殼

## 重要安全限制
本版本刻意不提供網銀密碼、交易密碼、OTP、驗證碼或 App 密碼欄位。不要把這些憑證存入客戶備註。
本版本也尚未加入 PDF／疾病問卷上傳。該功能應在第二階段以 Private Storage、存取政策、短效簽名 URL 和額外的個資控管實作。

## A. 建立 Supabase 專案
1. 登入 https://supabase.com/ 建立新專案。
2. 選擇適當區域，設定高強度資料庫密碼並妥善保管。
3. 開啟 Project Settings → API，取得 Project URL 與 anon/publishable key。
4. 不要使用或公開 service_role / secret key。

## B. 建立資料表與權限
1. Supabase Dashboard → SQL Editor → New query。
2. 開啟 `supabase/schema.sql`，完整複製並執行。
3. 確認 customers、bank_records、app_records 三張表均已建立，RLS 已啟用。

## C. 設定登入
1. Authentication → Providers → Email，確認 Email provider 已啟用。
2. Authentication → URL Configuration：
   - Site URL 設為正式網站網址。
   - Redirect URLs 加入正式網站網址（例如 `https://你的帳號.github.io/你的repo/`）。
3. 建議保持 Email confirmation 開啟。
4. 設定 SMTP／寄信服務，避免驗證信寄送限制影響正式使用。
5. 本版本使用電子郵件＋密碼登入。請使用獨立且強度足夠的密碼。

## D. 設定前端
1. 用文字編輯器開啟 `config.js`。
2. 將 `YOUR_SUPABASE_PROJECT_URL` 換成 Supabase Project URL。
3. 將 `YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY` 換成 anon/publishable key。
4. 不可將 service_role key 放進 config.js。

## E. 部署 GitHub Pages
1. 建立一個新的 GitHub repository，建議設為 Private（若目前 GitHub Pages 方案不支援 private Pages，請選擇支援私有來源的部署方式；網站本身即使公開，資料仍由登入與 RLS 保護）。
2. 上傳本資料夾內全部檔案，保留 `supabase` 子資料夾。
3. Repository → Settings → Pages，選擇部署分支及根目錄。
4. 等待部署完成，以 HTTPS 網址開啟。
5. 將正式網址填入 Supabase Authentication 的 Site URL 與 Redirect URLs。

## F. 驗收測試（必做）
1. 註冊帳號 A，完成 Email 驗證並登入。
2. 新增一筆測試客戶，確認可查看、編輯、刪除。
3. 使用無痕視窗註冊帳號 B，新增另一筆測試客戶。
4. 回到 A，確認看不到 B 的客戶；回到 B，確認看不到 A 的客戶。
5. 在 A 的登入狀態下，嘗試用 B 的客戶 UUID 讀取／修改／刪除，應被 RLS 阻擋或回傳空結果。
6. 登出後確認無法讀取客戶資料。
7. 測試 iPhone Safari、桌面 Chrome。

## G. 目前版本邊界
- 尚無 PDF 上傳、財務告知書表單、疾病問卷表單。
- 尚無管理員／跨帳號查詢功能。
- 網銀資料僅記錄銀行名稱、識別欄位及辦理狀態，不存完整網銀帳號或密碼。
- App 資料不存密碼。
- 客戶資料刪除會連帶刪除其網銀及 App 紀錄。
- 尚未建立正式備份與還原程序；正式存放真實客戶資料前，請先完成備份、權限及公司法遵確認。

## 部署前檢查
- [ ] SQL 已成功執行
- [ ] RLS 已啟用
- [ ] Email 驗證已啟用
- [ ] Site URL / Redirect URLs 正確
- [ ] config.js 已填入 URL 與 anon key
- [ ] 未將 service_role key 放入前端
- [ ] A、B 帳號隔離測試通過
- [ ] 尚未匯入真實客戶個資


## 家庭歸戶功能升級

本版本支援兩種方式：
1. 先建立客戶，再在客戶編輯畫面選擇家庭戶完成歸戶。
2. 先建立家庭戶，再從新增客戶畫面選擇該家庭戶新增成員。

部署前請先在 Supabase SQL Editor 執行 `supabase/household-migration.sql`。此升級採非破壞性變更，既有客戶不會被刪除，原有客戶預設維持未歸戶。家庭戶及客戶仍以登入帳號 owner_id 隔離。


## 身分證字號／居留證號欄位升級

1. 在 Supabase SQL Editor 執行 `supabase/national-id-migration.sql`。
2. 將本 ZIP 內所有檔案上傳至 GitHub Repository，覆蓋同名檔案。
3. 此欄位為選填；客戶明細預設遮蔽，只顯示末四碼。

重要：身分證字號屬敏感個人資料。此版本使用 Supabase RLS 限制每個登入帳號只能讀取自己的客戶資料，但資料庫欄位仍是一般文字欄位，並非應用層端對端加密。正式存放真實身分證字號前，應先確認公司個資規範與加密、備份及存取管理要求。

## 四份電子表單升級

本版在每位客戶明細頁新增四份可直接輸入、儲存及修改的電子表單：
- 血壓異常／高血壓問卷
- 肝炎病毒帶原或肝病問卷
- 血糖異常／糖尿病問卷
- 財務狀況告知書

### 升級步驟
1. Supabase Dashboard → SQL Editor，執行 `supabase/questionnaires-migration.sql`。
2. 將本資料夾所有檔案上傳至 GitHub `oopsweisys/crmsystem`，覆蓋同名檔案並新增 migration SQL。
3. 等待 GitHub Pages 部署完成，重新整理網站；若 iPhone PWA 未更新，完全關閉後重新開啟，必要時移除主畫面捷徑後重新加入。
4. 登入後開啟任一測試客戶，在客戶明細頁即可看到四份表單入口。

### 資料與安全注意
- 四份表單按「客戶」分開保存；同一家庭戶成員不共用問卷。
- 表單答案可分次儲存及再次修改。此版的「已完成」狀態尚未設置人工勾選流程，未填空白欄位不會阻止儲存。
- 問卷及財務答案目前以 JSONB 儲存在 Supabase，並以 RLS 限制客戶資料擁有者存取；這不等於欄位級端對端加密。
- 健康資料、身分證字號及財務資料均屬敏感資訊。正式輸入真實資料前，須先確認公司個資規範、Supabase 服務條款、加密、備份、MFA 與存取稽核需求。
- 本次只完成四份表單；網銀完整台幣／外幣帳號及登入帳密的加密保管庫仍是獨立後續項目，不要把網銀密碼填入問卷備註。
