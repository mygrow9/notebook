
# 車牌辨識張數月報表 GitHub Pages 網頁

這是一個純靜態網頁，可以直接放到 GitHub Pages。資料只在瀏覽器內處理，不會上傳到伺服器。

## 使用方式

1. 開啟網頁。
2. 選擇或拖曳 `01.xlsx` 到 `06.xlsx`。
3. 檢查 `加總`、`母單位月彙總`、`直條圖` 和月份分頁預覽。
4. 點選 `下載總表.xlsx`。

## 上傳到 GitHub Pages

1. 建立一個 GitHub repository。
2. 將本資料夾內的檔案上傳到 repository 根目錄。
3. 到 repository 的 `Settings` -> `Pages`。
4. Source 選 `Deploy from a branch`。
5. Branch 選 `main`，Folder 選 `/root`。
6. 儲存後等待 GitHub Pages 發佈完成。

## 檔案說明

- `index.html`: 網頁入口。
- `styles.css`: 頁面樣式。
- `src/app.js`: 上傳、解析、預覽、下載流程。
- `src/report-core.js`: 彙總規則。
- `tests/report-core.test.js`: 核心彙總測試。

## 驗證

在有 Node.js 的環境可執行：

```bash
node --test tests/*.test.js
```
=======
# notebook
放在公司筆電
>>>>>>> cb11df9b1398292056d7e794d3a93b2c58a6cdf1
