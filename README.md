# aidan-lab

小專案的實驗室。目前放的是小潮池。

| 位置 | 是什麼 |
| --- | --- |
| [`tidepool/`](tidepool/README.md) | [小潮池 Little Tide Pool](#小潮池-little-tide-pool)：放置型潮池遊戲，也是一個 Claude mod |
| `tools/make_covers.js` | 從遊戲畫面產生小潮池的三張封面圖（需要 Playwright） |
| `.claude-plugin/marketplace.json` | 讓 Claude 從這個 repo 安裝小潮池的 marketplace 設定 |

## 小潮池 Little Tide Pool

讓潮池裡每一張嘴都吃飽的放置型遊戲。同一份程式碼跑在兩個地方：

- **瀏覽器**：`tidepool/index.html`，純 HTML5 canvas，不需要建置。本機執行：在 `tidepool/` 裡跑 `npm start`，開 <http://localhost:8765>。
- **Claude 裡**：遊戲放在對話旁的面板，你的潮池變成對話的背景。桌面版的背景由 GPU 著色器每秒畫 30 次，每隻生物都會動。在 Claude Code 裡安裝：

  ```
  /plugin install little-tide-pool --marketplace Aidan79225/aidan-lab
  ```

兩邊用的是同一套規則、文字和圖，存檔可以互相搬。玩法、指令和開發方式都寫在 [`tidepool/README.md`](tidepool/README.md)。
