# Context Power Hero｜CLI to Film Prototype

獨立 HTML／CSS／JavaScript 互動原型，用於驗證首頁 Hero 由 CLI 到影片的可逆生成過程。此儲存庫與 Context Power 現有官網完全獨立，不包含官網程式、資料庫、配置或憑證，不會發布 ctpw.business。

## 操作

桌面在右側場景左右移動滑鼠，可逆查看 CLI 輸入、製作結構、三鏡分鏡、合成渲染及完整影片。滑鼠離開時保留進度。五段按鈕即時切換；方向鍵每次 5%，Home／End 到起點／完成態。

390px 手機採平面完成態、按鈕即時切換及可選水平拖動，預設不載入影片。點播放鍵後可以播放／暫停，仍保留靜態降級。prefers-reduced-motion 取消 3D、spring、掃描及自動播放，亦可透過按鈕查看五個靜態狀態。

影片於桌面完成態附近才載入，訪客互動後才嘗試靜音播放。離開完成態、Hero 離屏或分頁進入背景時暫停。載入失敗保留海報及可點擊的播放重試鍵。

## 本機開啟與編輯

在儲存庫根目錄啟動任何靜態 HTTP 伺服器，例如 `python3 -m http.server 4173`。不要直接雙擊 HTML 作媒體相容性驗收。`?p=0.5` 指定進度；`?mode=static` 強制靜態降級。

內容與 CTA 文案可在 `index.html` 修改，色彩與版面在 `styles.css` 修改，時間軸及播放控制在 `app.js` 修改，媒體置於 `assets/`。沒有 build 步驟、登入或後端表單。

## 預覽限制

CTA／導航未接駁正式官網，點擊只顯示原型提示。播放影片沿用現有 20 秒 Hero 示範素材，題材不同於海岸海報與分鏡；正式整合需換成同構圖、同題材素材。本輪功能原型並未實作全部微動效細節，完整動效文件另行交付。

本輪驗證範圍為 Chromium 桌面、390px 手機模擬及 reduced-motion；不代表所有真實手機或 Safari 已驗收。60fps／Core Web Vitals 是正式部署後的量測目標，並非本輪效能認證。

## 託管

本儲存庫為可部署靜態檔案。若啟用 GitHub Pages，來源選 `main` 分支的 `/ (root)`，無須 Actions 或額外 build。CDN 代理預覽若出現 External Content Notice，需按 `Open the page`；這是託管商入口提示，不是原型登入頁，頁面不要求任何個人資料。
