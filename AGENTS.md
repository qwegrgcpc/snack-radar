# AGENTS.md — 零食櫃效期管理 MVP (Snack Radar)

## 1. 專案目標與演進方向
- **目前階段（Phase 1）**：Mobile-first 零食櫃效期管理 PWA，核心解決「買了忘記吃」與「開封後效期縮短」的痛點。
- **未來擴充（Phase 2～3）**：將延伸至全廚房食材庫存與 AI 清冰箱食譜。資料庫與型別須預留 `storage_zone`、`quantity`、`unit` 欄位，但 Phase 1 UI 僅呈現零食櫃流程，**禁止提前實作未要求的 Phase 2/3 功能**。

## 2. 技術棧與硬性規範
- **Framework**：React 19 + Vite + TypeScript（`strict: true`，嚴禁使用 `any`）
- **Styling**：Tailwind CSS（Mobile-first 設計，基準視窗寬度 `390px`，桌機版居中限寬 `max-w-md mx-auto`）
- **Icons**：`lucide-react`
- **Data & Validation**：`@tanstack/react-query`、`zod`
- **Backend**：`@supabase/supabase-js`（Auth + PostgreSQL + RLS）
- **PWA**：`vite-plugin-pwa`
- **安全性**：所有 Supabase URL 與 Anon Key 必須透過 `import.meta.env.VITE_*` 讀取，並提供 `.env.example`，禁止將真實金鑰寫進程式碼。

## 3. 建議目錄結構
- `src/lib/supabase.ts`：Supabase Client 初始化
- `src/types/item.ts`：核心資料型別與 Zod Schema
- `src/utils/expiry.ts`：效期計算、排序與緊急度分級純函式（須附單元測試）
- `src/hooks/`：TanStack Query 資料存取 hooks（如 `useItems.ts`）
- `src/components/`：可複用 UI 元件（卡片、表單、底部導覽列）
- `src/pages/`：頁面層（`HomePage.tsx`、`StatsPage.tsx`、`LoginPage.tsx`）
- `supabase/migrations/`：SQL schema 與 RLS 定義檔

## 4. 核心商業邏輯（Single Source of Truth）
- **有效到期日（Effective Expiry Date）**：
  - 未開封（`opened_at === null`）：取 `expiry_date`。
  - 已開封且有設定 `opened_shelf_life_days`：取 `min(expiry_date, opened_at + opened_shelf_life_days)`。
- **緊急度分級（依剩餘天數 `daysLeft`）**：
  - `expired`：`daysLeft < 0`（深紅標示，置頂）
  - `critical`：`0 <= daysLeft <= 3`（紅燈）
  - `warning`：`4 <= daysLeft <= 14`（黃燈）
  - `safe`：`daysLeft > 14`（綠燈）

## 5. Agent 執行與驗收紀律
- 每次完成任務前，必須執行 `npm run build`（或 `npx tsc --noEmit`）確認無型別與編譯錯誤。
- 介面文字與對話回覆一律使用**繁體中文（台灣用語）**。
- 修改前先簡短列出預計新增或變更的檔案清單；若需安裝額外 npm 套件，先說明用途再安裝。