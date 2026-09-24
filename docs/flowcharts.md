# Flow chart ระบบสต็อกร้านอาหาร

แผนภาพทั้งหมดของระบบ ตั้งแต่ภาพรวม สิทธิ์ ข้อมูล ไปจนถึงทุก workflow ของ MVP อ้างอิงจาก `spec.md`, สมมติฐานใน `CLAUDE.md` (แทนข้อ §11 ที่ยังไม่ยืนยัน), กติกาใน `mock-data/scenarios.json` และ conventions ใน `docs/architecture.md`

แผนภาพเขียนด้วย [Mermaid](https://mermaid.js.org/) (แสดงผลได้ใน GitHub, GitLab, VS Code และ Obsidian) รหัส `S01`–`S15` คือสถานการณ์ทดสอบใน `mock-data/scenarios.json` และ `#NN` คือเลข ticket ใน `.scratch/restaurant-stock-mvp/issues/`

> **สถานะ:** #01 (โครงแอป), #02 (ตั้งค่า) และ #03 (วัตถุดิบ) merge แล้ว ticket อื่นกำลังพัฒนาตาม workflow ส่วนที่ยังไม่ merge คือแบบที่ ticket ต้องทำให้ตรง ชื่อฟังก์ชันและสถานะจริงอาจต่างเล็กน้อย

## สารบัญ

1. [ภาพรวมระบบ (context)](#1-ภาพรวมระบบ-context)
2. [Tech stack](#2-tech-stack)
3. [สถาปัตยกรรมและเส้นทางของคำขอ](#3-สถาปัตยกรรมและเส้นทางของคำขอ)
4. [สิทธิ์และการเข้าถึงข้อมูล](#4-สิทธิ์และการเข้าถึงข้อมูล)
5. [โครงสร้างข้อมูลหลัก](#5-โครงสร้างข้อมูลหลัก)
6. [Business flow ตั้งแต่ต้นจนจบ](#6-business-flow-ตั้งแต่ต้นจนจบ)
7. [ตั้งค่าข้อมูลหลัก (#02 #03 #06)](#7-ตั้งค่าข้อมูลหลัก-02-03-06)
8. [ใบสั่งซื้อและการอนุมัติ (#05)](#8-ใบสั่งซื้อและการอนุมัติ-05)
9. [รับสินค้าเข้าคลังกลาง (#07)](#9-รับสินค้าเข้าคลังกลาง-07)
10. [การตัดล็อต FEFO / FIFO (#04)](#10-การตัดล็อต-fefo--fifo-04)
11. [เติมสาขา: คำขอ → ส่ง → รับ (#08)](#11-เติมสาขา-คำขอ--ส่ง--รับ-08)
12. [รับยอดขายจาก POS (#09)](#12-รับยอดขายจาก-pos-09)
13. [คำนวณวัตถุดิบจากสูตร (#06)](#13-คำนวณวัตถุดิบจากสูตร-06)
14. [คิวรายการผิดพลาดและ retry (#12)](#14-คิวรายการผิดพลาดและ-retry-12)
15. [ยกเลิกและคืนรายการ (#13)](#15-ยกเลิกและคืนรายการ-13)
16. [บันทึกของเสีย (#10)](#16-บันทึกของเสีย-10)
17. [ตรวจนับและอนุมัติปรับยอด (#11)](#17-ตรวจนับและอนุมัติปรับยอด-11)
18. [Ledger และสูตรยอดพร้อมใช้ (#04)](#18-ledger-และสูตรยอดพร้อมใช้-04)
19. [Dashboard และการแจ้งเตือน (#14)](#19-dashboard-และการแจ้งเตือน-14)
20. [รายงานและ CSV (#15)](#20-รายงานและ-csv-15)
21. [Flow การพัฒนา](#21-flow-การพัฒนา)

---

## 1. ภาพรวมระบบ (context)

ใครใช้ระบบ และระบบคุยกับอะไรภายนอกบ้าง

```mermaid
flowchart LR
  subgraph People["ผู้ใช้ (7 บทบาท)"]
    ADM["ผู้ดูแลระบบ"]
    PUR["ผู้จัดการจัดซื้อ"]
    APR["ผู้อนุมัติ"]
    WH["พนักงานคลังกลาง"]
    BM["ผู้จัดการสาขา"]
    BS["พนักงานสาขา"]
    EXE["ผู้บริหาร"]
  end

  subgraph System["ระบบสต็อก (เว็บแอป)"]
    WEB["Next.js 16<br/>หน้าเว็บ + Server Actions"]
    HOOK["/api/pos/webhook<br/>ตรวจลายเซ็น HMAC"]
    DB[("Supabase<br/>Auth + Postgres + RLS<br/>ฟังก์ชันคำสั่งโดเมน")]
  end

  POS["ระบบ POS ของสาขา<br/>(สัญญาข้อมูล JSON ของเรา)"]
  SUP["ผู้ขาย / ซัพพลายเออร์"]
  XLS["Excel / CSV"]

  People -->|"ใช้งานผ่านเบราว์เซอร์<br/>คอม / แท็บเล็ต / มือถือ"| WEB
  WEB <-->|"อ่านผ่าน RLS<br/>เขียนผ่าน rpc()"| DB
  POS -->|"sale.completed<br/>sale.cancelled<br/>sale.refunded"| HOOK
  HOOK -->|"ingest_pos_event"| DB
  WEB -->|"ส่ง PO ที่อนุมัติแล้ว"| SUP
  SUP -->|"ส่งของถึงคลังกลาง"| WH
  WEB -->|"ส่งออกรายงาน"| XLS
```

| องค์ประกอบ             | หน้าที่                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| คลังกลาง (`CW`) 1 แห่ง | ซื้อ รับเข้า จัดเก็บ และกระจายไปสาขา                                          |
| สาขา (`BR-*`)          | รับโอน เก็บสต็อกของตัวเอง ขายผ่าน POS บันทึกของเสีย ตรวจนับ                   |
| POS                    | แหล่งข้อมูลการขาย ระบบนี้เป็นแหล่งข้อมูลสต็อก                                 |
| Supabase               | บัญชีผู้ใช้, ฐานข้อมูล, RLS ตาม site และบทบาท, ฟังก์ชันที่เปลี่ยนสต็อกทั้งหมด |

---

## 2. Tech stack

เวอร์ชันด้านล่างคือเวอร์ชันที่ติดตั้งจริงใน repo (`package.json`, `pnpm-lock.yaml`) และ container ของ Supabase local ณ ตอนเขียน

### 2.1 ชั้นของระบบ

```mermaid
flowchart TB
  subgraph Client["ฝั่งผู้ใช้"]
    BR["เบราว์เซอร์: คอม / แท็บเล็ต / มือถือ<br/>React 19 (Server + Client Components)"]
  end

  subgraph App["เว็บแอป: Next.js 16 (App Router, Node.js runtime)"]
    PX["proxy.ts<br/>refresh session, กันหน้าที่ต้อง login"]
    RSC["Server Components<br/>อ่านข้อมูลผ่าน RLS"]
    SA["Server Actions<br/>เรียกฟังก์ชันคำสั่งด้วย rpc()"]
    API["Route Handlers /api/*<br/>POS webhook (HMAC)"]
    UI["Tailwind CSS v4 + next/font<br/>token จาก DESIGN.md"]
  end

  subgraph SB["Supabase (local: Docker ต่อ worktree / production: Supabase Cloud)"]
    KONG["Kong 2.8<br/>API gateway"]
    AUTH["GoTrue v2.190<br/>Auth อีเมล + รหัสผ่าน, JWT"]
    REST["PostgREST v14<br/>Data API + rpc"]
    PG[("PostgreSQL 17<br/>RLS · plpgsql · pgTAP")]
  end

  POS["ระบบ POS"] -->|"HTTPS JSON + HMAC-SHA256"| API
  BR <-->|"HTTPS, cookie session"| PX
  PX --> RSC & SA
  RSC & SA -->|"@supabase/ssr + supabase-js<br/>(publishable key + JWT ผู้ใช้)"| KONG
  API -->|"supabase-js (secret key, server-only)"| KONG
  KONG --> AUTH & REST
  REST --> PG
  AUTH --> PG
```

### 2.2 รายการเทคโนโลยี

| ชั้น | เทคโนโลยี | เวอร์ชัน | ใช้ทำอะไร |
| --- | --- | --- | --- |
| Runtime | Node.js | 22.22 | รัน Next.js, สคริปต์ seed และเทสต์ |
| Package manager | pnpm | 11.4 | ติดตั้ง dependency (lockfile + `allowBuilds`), รันสคริปต์ทั้งหมด |
| ภาษา | TypeScript | 5.9 (strict) | ทั้งแอป เทสต์ และสคริปต์ |
| Web framework | Next.js | 16.3.6 | App Router, Server Components, Server Actions, `proxy.ts` (แทน middleware), Turbopack |
| UI library | React / React DOM | 19.2.8 | `useActionState` สำหรับฟอร์ม |
| Styling | Tailwind CSS (`@tailwindcss/postcss`) | 4.3 | token สี/ตัวอักษร/ระยะจาก DESIGN.md ผ่าน `@theme` (radius และ shadow ถูกปิด) |
| ฟอนต์ | `next/font/google` | – | Cormorant Garamond (หัวเรื่อง), Lora (เนื้อหา), **Noto Serif Thai** (อักษรไทย) |
| Auth + DB client | `@supabase/ssr` / `@supabase/supabase-js` | 0.12.7 / 2.117.1 | session ใน cookie, query ผ่าน RLS, `rpc()` เรียกคำสั่ง; client มี type จาก schema |
| Types ของ DB | postgres-meta (`pnpm db:types`) | 0.96.6 | สร้าง `src/lib/db/types.ts` จาก schema จริง |
| Backend | Supabase: PostgreSQL, GoTrue, PostgREST, Kong | PG 17.6 · GoTrue 2.190 · PostgREST 14.13 · Kong 2.8.1 | ฐานข้อมูล, บัญชีผู้ใช้, Data API; ปิด studio, realtime, storage, edge runtime, analytics, mail ใน local |
| Logic ธุรกิจ | PL/pgSQL (`security definer` + `app.*` helpers) | – | คำสั่งที่เปลี่ยนสต็อก, RLS policy, audit log, idempotency |
| Supabase CLI | `supabase` ผ่าน wrapper `pnpm sb` | 2.107 | stack local แยกต่อ worktree (project id + พอร์ต), migration, reset |
| Container | Docker Desktop | – | รัน Supabase local, pg_prove, postgres-meta |
| DB driver (seed/เทสต์) | postgres.js (`postgres`) | 3.4.9 | seed ตรงเข้า DB, DB integration test ใน transaction |
| Script runner | tsx | 4.23 | `pnpm db:seed` (โมดูล seed ต่อ ticket) |
| Unit + DB tests | Vitest | 5.0.1 | project `unit` (`src/**`) และ `db` (`tests/db/**`: rolled-back transaction ต่อเทสต์, นาฬิกาถูกตรึง) |
| DB tests | pgTAP + pg_prove | 3.36 | `supabase/tests/*.sql`: RLS ครบทุกตาราง, สิทธิ์ anon, policy รายบทบาท |
| E2E tests | Playwright (`@playwright/test`) | 1.63 | Chromium, 2 ขนาดจอ: desktop 1280 และ tablet 768 |
| Lint / format | ESLint 9 (`eslint-config-next`) · Prettier 3.9 | – | lint ทั้ง repo, format อัตโนมัติด้วย hook (printWidth 120) |
| อื่น ๆ | `uuid` v5 · `dotenv` · `server-only` | 14 · 18 · 0.0.1 | id ผู้ใช้ mock แบบคงที่, โหลด `.env.local`, กันโค้ดฝั่ง server หลุดไป client |

### 2.3 เครื่องมือพัฒนาและ agent

| เครื่องมือ | ใช้ทำอะไร |
| --- | --- |
| Claude Code | `CLAUDE.md`, rules ตามชนิดไฟล์ (`.claude/rules/`), agents (`ledger-reviewer`, `access-reviewer`, `design-reviewer`), skill `/implement-ticket`, hooks (กันแก้ `.env`, กันแก้ migration ที่อยู่บน main, ถามก่อนเขียน Supabase remote, format, typecheck ตอนจบงาน) |
| Supabase MCP + Agent Skills | เอกสาร/advisor/log ของ project remote `jgdmggsvfpnvjlbvcpca`; skill `supabase` และ `supabase-postgres-best-practices` |
| Playwright MCP | ถ่าย screenshot ตรวจ UI เทียบ DESIGN.md |
| Superset | workspace ต่อ ticket: `.superset/setup.sh` (copy env, จองพอร์ต dev, install, เปิด Supabase stack, seed), `run.sh`, `teardown.sh` |
| Claude Workflow | `mvp-fanout`: ทำ ticket ขนานใน git worktree → review → fix → merge ตามลำดับ dependency |

### 2.4 ระดับการทดสอบ

```mermaid
flowchart TB
  E2E["Playwright E2E<br/>login จริง + หน้าจอ desktop/tablet<br/>pnpm e2e"]
  DBT["Vitest DB scenarios<br/>คำสั่งจริงในนาม mock user ใต้ RLS<br/>transaction rollback, app.now() ตรึงเวลา<br/>pnpm test --project db"]
  TAP["pgTAP<br/>RLS ทุกตาราง, สิทธิ์ anon, policy<br/>pnpm db:test"]
  UNIT["Vitest unit<br/>format, แปลงหน่วย, helper<br/>pnpm test --project unit"]
  ORA["mock-data/validate.mjs<br/>oracle ของ scenario ตรงกับสูตรและล็อต"]
  E2E --> DBT --> TAP --> UNIT --> ORA
  V["pnpm verify = typecheck + lint + validate + pgTAP + Vitest"] -.-> DBT & TAP & UNIT & ORA
```

### 2.5 สภาพแวดล้อม (environment variables)

| ตัวแปร | ที่มา | ใช้ที่ |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `pnpm sb start` เขียนลง `.env.local` | เบราว์เซอร์และ server (ผ่าน RLS) |
| `SUPABASE_SECRET_KEY` | `pnpm sb start` | server เท่านั้น: POS webhook, seed (ห้ามขึ้นต้นด้วย `NEXT_PUBLIC_`) |
| `DATABASE_URL` | `pnpm sb start` | seed และ DB tests |
| `POS_WEBHOOK_SECRET` | ค่าเริ่มต้น local `dev-pos-secret` | ตรวจลายเซ็น HMAC ของ POS |
| `SEED_USER_PASSWORD` | ค่าเริ่มต้น local `stock-dev-1234` | รหัสผ่านของ mock user ทุกคน (local เท่านั้น) |

---

## 3. สถาปัตยกรรมและเส้นทางของคำขอ

### 3.1 คำขอจากผู้ใช้ (อ่านและเขียน)

```mermaid
sequenceDiagram
  autonumber
  actor U as ผู้ใช้
  participant P as proxy.ts
  participant S as Server Component / Action
  participant A as lib/auth.ts
  participant DB as Postgres (RLS)
  participant F as ฟังก์ชันคำสั่ง<br/>(security definer)

  U->>P: เปิดหน้า / ส่งฟอร์ม
  P->>P: refresh session cookie
  alt ยังไม่ login
    P-->>U: redirect /login
  else login แล้ว
    P->>S: ส่งต่อคำขอ
    S->>A: requireUser()
    A->>DB: app_users + user_roles + sites (ผ่าน RLS)
    DB-->>A: ผู้ใช้ บทบาท site ที่เข้าถึงได้
    alt อ่านข้อมูล
      S->>DB: select ... (RLS กรองตาม site/บทบาท)
      DB-->>S: เฉพาะแถวที่มีสิทธิ์
    else เปลี่ยนข้อมูล
      S->>F: supabase.rpc('command', {..., idempotency_key})
      F->>F: app.require_role() / app.require_site()
      alt ไม่มีสิทธิ์หรือกติกาไม่ผ่าน
        F-->>S: error code เช่น forbidden, self_approval_forbidden
        S-->>U: ข้อความไทยจาก lib/errors.ts
      else ผ่าน
        F->>DB: เขียนเอกสาร + ledger + audit ใน transaction เดียว
        F-->>S: ผลลัพธ์
        S->>S: revalidatePath()
      end
    end
    S-->>U: หน้าเว็บ (Thai UI)
  end
```

### 3.2 หลักการ 6 ข้อที่ทุกฟีเจอร์ต้องรักษา

```mermaid
flowchart TB
  I1["1. สต็อกเปลี่ยนได้เฉพาะในฟังก์ชัน Postgres<br/>transaction เดียว + lock ล็อตที่ตัด"]
  I2["2. ledger แก้/ลบไม่ได้<br/>แก้ผิดด้วย reversal เท่านั้น"]
  I3["3. ทุกตารางมี RLS<br/>กรองตาม site และบทบาท"]
  I4["4. ทุกคำสั่งที่เปลี่ยนสต็อกมี idempotency key<br/>ส่งซ้ำ = ไม่เปลี่ยนอะไร"]
  I5["5. จำนวนและเงินเป็น numeric<br/>ไม่ใช้ float"]
  I6["6. ข้อที่ spec §11 ยังไม่ยืนยัน<br/>เป็นค่าตั้ง ไม่ฝังตายตัว"]
  I1 --- I2 --- I3
  I4 --- I5 --- I6
```

---

## 4. สิทธิ์และการเข้าถึงข้อมูล

### 4.1 การตัดสินสิทธิ์ของทุกคำสั่ง

```mermaid
flowchart TD
  R["คำขอจากผู้ใช้"] --> L{"login อยู่?"}
  L -- ไม่ --> LOGIN["ไปหน้า /login"]
  L -- ใช่ --> ACT{"ผู้ใช้ active?"}
  ACT -- ไม่ --> DENY["forbidden"]
  ACT -- ใช่ --> ROLE{"มีบทบาทที่คำสั่งต้องการ?<br/>app.require_role"}
  ROLE -- ไม่ --> DENY
  ROLE -- ใช่ --> SITE{"เข้าถึง site ของเอกสาร?<br/>all_sites หรือ user_sites<br/>app.require_site"}
  SITE -- ไม่ --> DENY
  SITE -- ใช่ --> SOD{"คำสั่งอนุมัติ?"}
  SOD -- ไม่ --> OK["ทำคำสั่ง + audit_log"]
  SOD -- ใช่ --> SELF{"ผู้อนุมัติ = ผู้สร้าง?"}
  SELF -- ใช่ --> SELFDENY["self_approval_forbidden"]
  SELF -- ไม่ --> OK
```

### 4.2 ตารางสิทธิ์ตามบทบาท (spec §3)

| บทบาท            | site ที่เห็น | ทำได้                                                                       | ทำไม่ได้                    |
| ---------------- | ------------ | --------------------------------------------------------------------------- | --------------------------- |
| ผู้ดูแลระบบ      | ทุก site     | ตั้งค่า site/location/ผู้ใช้/วัตถุดิบ/สูตร/POS, จับคู่เมนู, retry exception | –                           |
| ผู้จัดการจัดซื้อ | คลังกลาง     | สร้าง/แก้/ส่งอนุมัติ PO, ผู้ขายและราคา                                      | อนุมัติ PO ของตัวเอง        |
| ผู้อนุมัติ       | ทุก site     | อนุมัติ/ปฏิเสธ PO และผลต่างการตรวจนับ                                       | อนุมัติเอกสารที่ตัวเองสร้าง |
| พนักงานคลังกลาง  | คลังกลาง     | รับของ, อนุมัติ/จัด/ส่งคำขอเติม, ตรวจนับคลัง                                | ดูสต็อกสาขา                 |
| ผู้จัดการสาขา    | สาขาตน       | ขอเติม, รับโอน, ตรวจนับ, ของเสีย, ดูยอดสาขา                                 | ดูหรือแก้ข้อมูลสาขาอื่น     |
| พนักงานสาขา      | สาขาตน       | ดูยอด/ล็อต, รับสินค้า, บันทึกของเสียตามสิทธิ์                               | ปรับยอด, อนุมัติ            |
| ผู้บริหาร        | ทุก site     | อ่านภาพรวมและรายงานข้ามสาขา                                                 | เขียนทุกอย่าง (S08)         |

### 4.3 การเลือก site ที่ทำงาน

```mermaid
flowchart LR
  C["cookie: site"] --> V{"ค่าใน cookie"}
  V -- "'all' และเข้าถึงได้ >1 site" --> ALL["โหมดทุก site"]
  V -- "รหัส site ที่เข้าถึงได้" --> ONE["site นั้น"]
  V -- "ว่าง / ไม่มีสิทธิ์" --> FIRST["site แรกที่เข้าถึงได้"]
  ONE --> NOTE["UI กรองตาม site นี้<br/>แต่ RLS เป็นตัวบังคับจริง"]
  ALL --> NOTE
  FIRST --> NOTE
```

---

## 5. โครงสร้างข้อมูลหลัก

```mermaid
erDiagram
  SITES ||--o{ LOCATIONS : "มี"
  SITES ||--o{ USER_SITES : ""
  APP_USERS ||--o{ USER_SITES : "สังกัด"
  APP_USERS ||--o{ USER_ROLES : "มีบทบาท"
  APP_USERS ||--o{ AUDIT_LOG : "ทำรายการ"

  ITEMS ||--o{ ITEM_UNITS : "อัตราแปลง"
  ITEMS ||--o{ LOTS : ""
  LOCATIONS ||--o{ LOTS : "เก็บที่"
  LOTS ||--o{ STOCK_MOVEMENTS : "เคลื่อนไหว"
  LOCATIONS ||--o{ STOCK_MOVEMENTS : ""

  SUPPLIERS ||--o{ SUPPLIER_PRICES : ""
  SUPPLIERS ||--o{ PURCHASE_ORDERS : ""
  PURCHASE_ORDERS ||--|{ PO_LINES : ""
  PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : ""
  GOODS_RECEIPTS ||--|{ GR_LINES : "สร้างล็อต"

  REPLENISHMENT_REQUESTS ||--o{ TRANSFERS : ""
  TRANSFERS ||--|{ TRANSFER_LINES : "ล็อตที่ตัด"
  TRANSFERS ||--o{ TRANSFER_DISCREPANCIES : ""

  RECIPES ||--|{ RECIPE_VERSIONS : "เวอร์ชัน"
  RECIPE_VERSIONS ||--|{ RECIPE_INGREDIENTS : ""
  RECIPES ||--o{ RECIPE_OPTIONS : "ตัวเลือก"
  POS_MENUS }o--o| RECIPES : "จับคู่"

  POS_EVENTS ||--|{ POS_LINES : ""
  POS_LINES ||--o{ POS_LINE_MOVEMENTS : "ตัดสต็อก"

  LOTS ||--o{ WASTE_RECORDS : ""
  STOCK_COUNTS ||--|{ STOCK_COUNT_LINES : "ต่อล็อต"
```

| กลุ่ม             | ตาราง                                                                                 | ticket        |
| ----------------- | ------------------------------------------------------------------------------------- | ------------- |
| องค์กรและสิทธิ์   | sites, locations, app_users, user_roles, user_sites, audit_log                        | #01 ✅, #02   |
| วัตถุดิบ          | items, item_units (อัตราแปลงเป็นหน่วยฐาน g / ml / pc)                                 | #03 ✅        |
| สต็อก             | lots, stock_movements (ledger), command_log (idempotency)                             | #04           |
| จัดซื้อ           | suppliers, supplier_prices, purchase_orders(+lines)                                   | #05           |
| สูตร              | recipes, recipe_versions, recipe_ingredients, recipe_options(+adjustments), pos_menus | #06           |
| รับของ            | goods_receipts(+lines)                                                                | #07           |
| โอน               | replenishment_requests(+lines), transfers(+lines), transfer_discrepancies             | #08           |
| POS               | pos_events, pos_lines, pos_line_movements                                             | #09, #12, #13 |
| ของเสีย / ตรวจนับ | waste_records, stock_counts(+lines)                                                   | #10, #11      |

---

## 6. Business flow ตั้งแต่ต้นจนจบ

```mermaid
flowchart TD
  subgraph S1["1. ตั้งค่า (#02 #03 #06)"]
    A1["site, location, ผู้ใช้, บทบาท"]
    A2["วัตถุดิบ + หน่วยแปลง + lot policy + จุดสั่งซื้อ"]
    A3["ผู้ขาย + ราคา"]
    A4["สูตรมีเวอร์ชัน + ตัวเลือก + จับคู่เมนู POS"]
    A5["ยอดตั้งต้นรายล็อต (นับก่อนใช้จริง)"]
  end

  subgraph S2["2. วางแผนและจัดซื้อ (#05)"]
    B1["ดูยอดพร้อมใช้ + ระหว่างขนส่ง + PO ค้างรับ"]
    B2["สร้าง PO ร่าง"]
    B3["ส่งอนุมัติ"]
    B4{"ผู้อนุมัติ"}
    B5["ส่งผู้ขาย"]
  end

  subgraph S3["3. รับเข้าคลังกลาง (#07)"]
    C1["ตรวจของจริงกับ PO"]
    C2["รับเต็ม / บางส่วน / ปฏิเสธ"]
    C3["สร้างล็อต + เพิ่มยอดคลัง"]
  end

  subgraph S4["4. เติมสาขา (#08)"]
    D1["สาขาขอเติม"]
    D2["คลังอนุมัติ + จัดของตาม FEFO/FIFO"]
    D3["ส่ง → ระหว่างขนส่ง"]
    D4["สาขายืนยันรับ + ส่วนต่าง"]
  end

  subgraph S5["5. ขาย (#09 #12 #13)"]
    E1["POS ส่ง event"]
    E2["คำนวณวัตถุดิบจากสูตร ณ เวลาขาย"]
    E3["ตัดล็อตสาขา"]
    E4["exception queue"]
    E5["ยกเลิก / คืน"]
  end

  subgraph S6["6. ควบคุม (#10 #11)"]
    F1["บันทึกของเสียรายล็อต"]
    F2["ตรวจนับ → ผลต่าง → อนุมัติ → ปรับยอด"]
  end

  subgraph S7["7. วิเคราะห์ (#14 #15)"]
    G1["Dashboard แจ้งเตือน"]
    G2["รายงาน + CSV"]
  end

  S1 --> B1
  B1 --> B2 --> B3 --> B4
  B4 -- อนุมัติ --> B5
  B4 -- ปฏิเสธ + เหตุผล --> B2
  B5 --> C1 --> C2 --> C3
  C3 --> D1
  D1 --> D2 --> D3 --> D4
  D4 --> E1
  E1 --> E2 --> E3
  E2 -. ไม่มีสูตร / สต็อกไม่พอ .-> E4
  E3 --> E5
  D4 --> F1
  E3 --> F2
  C3 & D4 & E3 & F1 & F2 --> G1 & G2
  G1 -. ต่ำกว่าจุดสั่งซื้อ .-> B1
```

---

## 7. ตั้งค่าข้อมูลหลัก (#02 #03 #06)

```mermaid
flowchart LR
  subgraph Org["องค์กร (#01 #02)"]
    O1["สร้าง site<br/>(คลังกลางได้แห่งเดียว)"] --> O2["สร้าง location ใน site"]
    O3["สร้างผู้ใช้"] --> O4["กำหนดบทบาท (หลายบทบาทได้)"] --> O5["กำหนด site หรือทุก site"]
  end
  subgraph Item["วัตถุดิบ (#03)"]
    I1["สร้างวัตถุดิบ<br/>หน่วยฐาน g / ml / pc"] --> I2["อัตราแปลง<br/>เช่น ลัง 12 ขวด = 8,400 ml"] --> I3["lot policy FEFO/FIFO<br/>จุดสั่งซื้อ คลัง/สาขา<br/>อายุเก็บ"]
  end
  subgraph Recipe["สูตร (#06)"]
    R1["สร้างสูตร"] --> R2["เวอร์ชัน + วันเริ่มใช้<br/>(เวอร์ชันที่เริ่มใช้แล้วแก้ไม่ได้)"] --> R3["ส่วนผสมเป็นหน่วยฐาน"]
    R1 --> R4["ตัวเลือก: add / remove / replace"]
    R5["รหัสเมนู POS"] --> R6{"จับคู่สูตรแล้ว?"}
    R6 -- ไม่ --> R7["แสดงในรายการเมนูที่ยังไม่มีสูตร"]
  end
  Org --> AUD["ทุกการแก้ไข → audit_log<br/>ผู้ทำ เวลา เหตุผล before/after"]
  Item --> AUD
  Recipe --> AUD
```

**การแปลงหน่วย:** ทุกจำนวนที่เข้าระบบถูกแปลงเป็นหน่วยฐาน **ครั้งเดียว** ผ่าน `to_base(item, qty, unit)` ถ้าเป็นหน่วยที่ไม่รู้จักจะได้ error `unknown_unit` ไม่ใช่ศูนย์

```mermaid
flowchart LR
  Q["จำนวน + หน่วย<br/>เช่น 2 ลัง น้ำปลา"] --> B{"หน่วย = หน่วยฐาน?"}
  B -- ใช่ --> OUT["ใช้จำนวนเดิม"]
  B -- ไม่ --> F{"มีอัตราแปลงของวัตถุดิบนี้?"}
  F -- ไม่ --> ERR["error: unknown_unit"]
  F -- ใช่ --> M["จำนวน × to_base<br/>2 × 8,400 = 16,800 ml"] --> OUT
```

---

## 8. ใบสั่งซื้อและการอนุมัติ (#05)

### 8.1 สถานะของ PO

```mermaid
stateDiagram-v2
  [*] --> draft : ผู้จัดการจัดซื้อสร้าง
  draft --> draft : แก้รายการ / ราคา
  draft --> pending_approval : ส่งอนุมัติ
  pending_approval --> approved : ผู้อนุมัติ (≠ ผู้สร้าง)
  pending_approval --> rejected : ปฏิเสธ + เหตุผล
  rejected --> draft : แก้แล้วส่งใหม่
  approved --> sent : ส่งผู้ขาย
  sent --> partially_received : รับบางส่วน
  approved --> partially_received : รับบางส่วน
  partially_received --> received : รับครบ
  sent --> received : รับครบ
  approved --> received : รับครบ
  received --> [*]

  state "ร่าง" as draft
  state "รออนุมัติ" as pending_approval
  state "อนุมัติแล้ว" as approved
  state "ถูกปฏิเสธ" as rejected
  state "ส่งผู้ขายแล้ว" as sent
  state "รับบางส่วน" as partially_received
  state "รับครบ" as received
```

### 8.2 การอนุมัติ (S01)

```mermaid
flowchart TD
  S["approve_po(PO)"] --> R{"บทบาท approver?"}
  R -- ไม่ --> E1["forbidden<br/>(S01: U-STAFF-SIAM)"]
  R -- ใช่ --> ST{"สถานะ = รออนุมัติ?"}
  ST -- ไม่ --> E2["error สถานะไม่ถูกต้อง"]
  ST -- ใช่ --> SELF{"ผู้อนุมัติ = ผู้สร้าง?"}
  SELF -- ใช่ --> E3["self_approval_forbidden<br/>(S01: U-DUAL)"]
  SELF -- ไม่ --> OK["สถานะ → อนุมัติแล้ว<br/>บันทึกผู้อนุมัติ + เวลา<br/>audit_log"]
  OK --> SEND["send_po ได้"]
  X["send_po กับ PO ที่ยังไม่อนุมัติ"] --> E4["po_not_approved (S01)"]
```

หน้าอนุมัติต้องแสดง ผู้ขาย รายการ จำนวน หน่วยซื้อ ราคา ยอดรวม และเหตุผลการสั่ง

---

## 9. รับสินค้าเข้าคลังกลาง (#07)

```mermaid
flowchart TD
  START["พนักงานคลังเปิด PO ค้างรับ"] --> A{"PO อนุมัติแล้ว?"}
  A -- ไม่ --> NO["รับไม่ได้<br/>(เว้นรับฉุกเฉินที่มีสิทธิ์เฉพาะ + เหตุผล)"]
  A -- ใช่ --> FORM["กรอกต่อรายการ:<br/>จำนวนรับ / ปฏิเสธ (หน่วยซื้อ)<br/>ราคาจริง, เลขล็อต, วันหมดอายุ, คุณภาพ"]
  FORM --> IK{"idempotency key<br/>เคยใช้แล้ว?"}
  IK -- ใช่ --> DUP["คืนผลเดิม: duplicate<br/>ยอดไม่เพิ่ม (S02 step 2)"]
  IK -- ไม่ --> OVER{"รับเกินยอดสั่ง?"}
  OVER -- "ใช่ ไม่มีเหตุผล" --> ERR["ปฏิเสธ: ต้องระบุเหตุผล"]
  OVER -- "ไม่ / มีเหตุผล" --> CONV["แปลงเป็นหน่วยฐาน<br/>70 kg → 70,000 g"]
  CONV --> LOT["สร้างล็อต<br/>ต้นทุน/หน่วยฐาน = ราคาจริง ÷ อัตราแปลง<br/>146 ÷ 1,000 = 0.146 บาท/ก."]
  LOT --> MOV["movement: receipt +70,000 g"]
  MOV --> PO{"รับครบทุกบรรทัด?"}
  PO -- ใช่ --> FULL["PO → รับครบ"]
  PO -- ไม่ --> PART["PO → รับบางส่วน<br/>ค้างรับ 30,000 g (S02)"]
```

---

## 10. การตัดล็อต FEFO / FIFO (#04)

ใช้ร่วมกันโดยการโอน (#08) ยอดขาย POS (#09) และของเสียที่ไม่ได้ระบุล็อต

```mermaid
flowchart TD
  IN["ต้องการตัด: site/location, วัตถุดิบ, จำนวน (หน่วยฐาน)"] --> POL{"lot policy ของวัตถุดิบ"}
  POL -- FEFO --> O1["เรียงล็อต: expires_on, received_at"]
  POL -- FIFO --> O2["เรียงล็อต: received_at"]
  O1 & O2 --> EXP["ตัดล็อตหมดอายุออก<br/>expires_on < วันนี้ (เวลาไทย)"]
  EXP --> LOCK["select ... for update<br/>lock ล็อตที่เหลือตามลำดับ"]
  LOCK --> SUM{"ยอดรวมพอ?"}
  SUM -- ไม่ --> ERR["error: insufficient_stock<br/>ไม่ตัดบางส่วน ไม่มี movement"]
  SUM -- ใช่ --> LOOP["ไล่ตัดทีละล็อตจนครบ"]
  LOOP --> OUT["คืนรายการ ล็อต + จำนวน<br/>ให้คำสั่งที่เรียกเขียน movement"]
```

**ตัวอย่างจาก mock data (S03):**

| วัตถุดิบ          | policy | ขอ       | ล็อตที่ได้                             | เหตุผล                                    |
| ----------------- | ------ | -------- | -------------------------------------- | ----------------------------------------- |
| กะทิ              | FEFO   | 5,000 ml | `CW-COCONUT-B`                         | หมดอายุก่อน (5 ต.ค.) แม้รับทีหลัง         |
| ข้าวหอมมะลิ       | FIFO   | 50,000 g | `CW-RICE-A` 45,000 + `CW-RICE-B` 5,000 | ล็อตเก่ากว่าก่อน                          |
| ใบกะเพรา          | FEFO   | 1,000 g  | `CW-BASIL-B`                           | `CW-BASIL-A` หมดอายุแล้ว ห้ามจัดส่ง       |
| หมูสับ (สาขาสยาม) | FEFO   | 300 g    | `SIAM-PORK-A`                          | หมดอายุวันนี้ ยังใช้ได้ ต้องใช้ก่อน (S04) |

---

## 11. เติมสาขา: คำขอ → ส่ง → รับ (#08)

### 11.1 สถานะ

```mermaid
stateDiagram-v2
  [*] --> submitted : สาขาขอเติม
  submitted --> approved : คลังอนุมัติ
  submitted --> rejected : คลังปฏิเสธ
  approved --> in_transit : ship_transfer (ตัดล็อตคลัง)
  in_transit --> received : receive_transfer รับครบ
  in_transit --> received_with_discrepancy : รับไม่ครบ
  received_with_discrepancy --> [*] : สอบสวนส่วนต่าง
  received --> [*]

  state "ส่งคำขอแล้ว" as submitted
  state "อนุมัติแล้ว" as approved
  state "ถูกปฏิเสธ" as rejected
  state "ระหว่างขนส่ง" as in_transit
  state "รับครบ" as received
  state "รับมีส่วนต่าง" as received_with_discrepancy
```

### 11.2 ลำดับเหตุการณ์และยอดคงเหลือ (S03)

```mermaid
sequenceDiagram
  autonumber
  actor BM as ผู้จัดการสาขาสยาม
  actor WH as พนักงานคลังกลาง
  participant CW as ยอดคลังกลาง
  participant T as ระหว่างขนส่ง
  participant BR as ยอดสาขาสยาม

  Note over CW,BR: เริ่ม: หมูสับ CW 35,000 g · สยาม 3,000 g
  BM->>WH: คำขอเติม RQ-2609-002 (หมู 10,000 g ฯลฯ)
  WH->>WH: อนุมัติ + จัดของตาม FEFO (CW-PORK-A)
  WH->>CW: ship_transfer: transfer_out −10,000
  CW->>T: +10,000 (ไม่นับในยอดพร้อมใช้ของทั้งสองฝั่ง)
  Note over CW,BR: CW 25,000 · ขนส่ง 10,000 · สยาม 3,000
  BM->>T: receive_transfer: รับจริง 9,000 ("ถุงรั่ว 1 ถุง")
  T->>BR: transfer_in +9,000
  T->>T: ส่วนต่าง 1,000 → under_investigation
  Note over CW,BR: CW 25,000 · ขนส่ง 0 · สยาม 12,000 · ส่วนต่าง 1,000
```

---

## 12. รับยอดขายจาก POS (#09)

### 12.1 เส้นทางของ event

```mermaid
sequenceDiagram
  autonumber
  participant POS as POS สาขา
  participant W as /api/pos/webhook
  participant F as ingest_pos_event
  participant C as command_log
  participant R as explode_menu
  participant A as ตัวตัดล็อต
  participant L as ledger

  POS->>W: POST JSON + X-POS-Signature
  W->>W: ตรวจ HMAC-SHA256(body, POS_WEBHOOK_SECRET)
  alt ลายเซ็นผิด
    W-->>POS: 401 (ไม่บันทึกอะไร)
  else ถูกต้อง
    W->>W: source มีสิทธิ์ส่งให้สาขานี้?
    W->>F: ingest (service role)
    F->>F: บันทึก pos_events + pos_lines
    loop ทุก line
      F->>C: key = event_id + line_id + event_type
      alt เคยประมวลผลแล้ว
        C-->>F: duplicate (ยอดไม่เปลี่ยน, S04 step 2)
      else ใหม่
        F->>R: เมนู, ตัวเลือก, จำนวน, occurred_at
        alt ไม่มีสูตร
          R-->>F: no_recipe
          F->>F: line → exception (S09)
        else ได้รายการวัตถุดิบ
          F->>A: ตัดทุกวัตถุดิบของ line ที่สาขาที่ขาย
          alt สต็อกไม่พอ (วัตถุดิบใดก็ได้)
            A-->>F: insufficient_stock
            F->>F: ทั้ง line → exception ไม่ตัดบางส่วน (S12)
          else พอ
            A-->>F: ล็อต + จำนวน
            F->>L: movement: sale −qty ต่อล็อต
            F->>F: line → deducted
          end
        end
      end
    end
    F-->>W: ผลต่อ line
    W-->>POS: 200
  end
```

### 12.2 สถานะของ POS line

```mermaid
stateDiagram-v2
  [*] --> received
  received --> deducted : ตัดสต็อกสำเร็จ
  received --> exception : no_recipe / insufficient_stock / bad_conversion
  exception --> deducted : แก้แล้ว retry (#12)
  deducted --> cancelled : sale.cancelled → reversal (#13)
  deducted --> refunded : sale.refunded → ของเสียหรือคืนเข้าที่ผ่านตรวจ (#13)

  state "รับแล้ว" as received
  state "ตัดสต็อกแล้ว" as deducted
  state "ผิดพลาด" as exception
  state "ยกเลิก" as cancelled
  state "คืนเงิน" as refunded
```

**กติกาสำคัญ**

- ยอดขายสาขา A ไม่กระทบสาขา B หรือคลังกลาง (S05)
- event มาช้าใช้สูตรเวอร์ชัน ณ `occurred_at` ไม่ใช่เวลาที่ได้รับ (S10)
- วันขายในรายงานใช้ `business_date` จาก POS

---

## 13. คำนวณวัตถุดิบจากสูตร (#06)

```mermaid
flowchart TD
  IN["เมนู POS + ตัวเลือก + จำนวนจาน + เวลาขาย"] --> MAP{"เมนูจับคู่สูตรแล้ว?"}
  MAP -- ไม่ --> NR["no_recipe"]
  MAP -- ใช่ --> VER["เลือกเวอร์ชันล่าสุดที่<br/>effective_from ≤ เวลาขาย"]
  VER --> BASE["ส่วนผสมต่อจานของเวอร์ชันนั้น"]
  BASE --> OPT{"ตัวเลือกถัดไป?"}
  OPT -- add --> ADD["บวกวัตถุดิบ<br/>ไข่ดาว: +ไข่ 1, +น้ำมัน 20 ml"]
  OPT -- remove --> REM["ตัดวัตถุดิบออก<br/>ไม่ใส่ถั่ว: −ถั่วลิสง"]
  OPT -- replace --> REP["เปลี่ยนวัตถุดิบ ปริมาณเท่าเดิม<br/>เปลี่ยนเป็นไก่: หมู → อกไก่"]
  ADD & REM & REP --> OPT
  OPT -- หมดแล้ว --> MUL["× จำนวนจาน"] --> OUT["รายการวัตถุดิบ (หน่วยฐาน)"]
```

**ตัวอย่าง (S10):** ผัดกะเพรา v1 ใช้หมู 150 g ส่วน v2 ใช้หมู 160 g โดย v2 เริ่มมีผล 24 ก.ย. 2569 00:00 น. (เวลาไทย)

| event                       | เวลาขาย (ไทย) | เวอร์ชัน | หมู   | กะเพรา |
| --------------------------- | ------------- | -------- | ----- | ------ |
| E-1005 (มาถึงหลังเที่ยงคืน) | 23 ก.ย. 23:50 | v1       | 150 g | 10 g   |
| E-1006                      | 24 ก.ย. 09:00 | v2       | 160 g | 15 g   |

---

## 14. คิวรายการผิดพลาดและ retry (#12)

```mermaid
flowchart TD
  EX["line สถานะ exception<br/>เหตุผล: no_recipe / insufficient_stock / bad_conversion"] --> Q["หน้า exception queue<br/>กรองสาขา / เหตุผล / สถานะ"]
  Q --> WHY{"เหตุผล"}
  WHY -- no_recipe --> FIX1["ผู้ดูแลจับคู่เมนู → สูตร"]
  WHY -- bad_conversion --> FIX2["แก้หน่วยแปลงวัตถุดิบ"]
  WHY -- insufficient_stock --> FIX3["รับโอน / ตรวจนับ / ปรับยอดให้ถูก"]
  FIX1 & FIX2 & FIX3 --> RETRY["กด retry → retry_pos_line"]
  RETRY --> ONCE{"line นี้ตัดไปแล้ว?"}
  ONCE -- ใช่ --> DUP["duplicate: ไม่ตัดซ้ำ (S09 step 4)"]
  ONCE -- ไม่ --> AGAIN["ประมวลผลแบบเดียวกับ ingest"]
  AGAIN -- สำเร็จ --> RES["resolved + ตัดสต็อก<br/>(S09: ไข่สยาม 90 → 88)"]
  AGAIN -- ยังไม่ผ่าน --> EX
```

**หน้ากระทบยอด:** แยกตามสาขา × business_date แสดงจำนวน line ทั้งหมด, ตัดแล้ว, exception และยกเลิก

---

## 15. ยกเลิกและคืนรายการ (#13)

```mermaid
flowchart TD
  E["event จาก POS"] --> T{"event_type"}
  T -- sale.cancelled --> C1{"line ต้นทางถูกตัดแล้ว<br/>และยังไม่เคยยกเลิก?"}
  C1 -- ไม่ --> X1["exception (ไม่ใช่ error เงียบ)"]
  C1 -- ใช่ --> C2["reversal ทุก movement ของ line นั้น<br/>กลับเข้าล็อตเดิม"]
  C2 --> C3["S13: ยกเลิกผัดไทย → กุ้ง เส้น ไข่ กลับเข้าล็อตเดิม<br/>กะเพราใน line อื่นไม่ถูกแตะ"]
  T -- sale.refunded --> R1{"refund_disposition"}
  R1 -- waste --> R2["ยอดพร้อมใช้ไม่เพิ่ม<br/>บันทึกของเสีย customer_return<br/>มูลค่าจากล็อตที่ตัดจริง"]
  R2 --> R3["S14: หมู 150 g มูลค่า 21.75 บาท<br/>ยอดสยามคงที่ 2,700 g"]
  R1 -- restock_inspected --> R4["คืนเข้าที่ผ่านการตรวจ<br/>(กรณีของยังไม่ได้ปรุง)"]
  C2 & R2 & R4 --> IDEM["ส่ง event ซ้ำ = duplicate"]
```

---

## 16. บันทึกของเสีย (#10)

```mermaid
flowchart TD
  S["พนักงาน / ผู้จัดการสาขา"] --> P{"มีสิทธิ์เขียนใน site?<br/>(ผู้บริหารเขียนไม่ได้: S08)"}
  P -- ไม่ --> F["forbidden"]
  P -- ใช่ --> L["เลือกล็อตของ site ตน<br/>เห็นยอดคงเหลือ + หน่วย"]
  L --> I["ประเภท: expired / damaged / spoiled /<br/>prep_loss / customer_return / other<br/>+ เหตุผล + จำนวน (+ หลักฐาน)"]
  I --> Q{"จำนวน ≤ ยอดล็อต?"}
  Q -- ไม่ --> E["ปฏิเสธ: เกินยอดล็อต"]
  Q -- ใช่ --> K{"idempotency key ซ้ำ?"}
  K -- ใช่ --> D["duplicate"]
  K -- ไม่ --> M["movement: waste −qty จากล็อตนั้น<br/>มูลค่า = qty × ต้นทุนล็อต"]
  M --> EX["S06: ถั่วงอก ARI-SPROUT-A 2,000 g<br/>ล็อต 2,500 → 500, มูลค่า 60 บาท"]
```

---

## 17. ตรวจนับและอนุมัติปรับยอด (#11)

```mermaid
stateDiagram-v2
  [*] --> counting : สร้างใบนับจากล็อตใน location
  counting --> pending_approval : submit (snapshot ยอดระบบ)
  counting --> counting : ผลต่างไม่มีเหตุผล → variance_reason_required
  pending_approval --> approved : ผู้อนุมัติ (≠ ผู้ส่ง)
  pending_approval --> rejected : ปฏิเสธ
  approved --> [*] : movement count_adjustment ต่อล็อต
  rejected --> [*] : ยอดไม่เปลี่ยน

  state "กำลังนับ" as counting
  state "รออนุมัติผลต่าง" as pending_approval
  state "อนุมัติ → ปรับยอด" as approved
  state "ปฏิเสธ" as rejected
```

```mermaid
flowchart LR
  A["ยอดระบบ ณ เวลาส่ง"] --> V["ผลต่าง = นับได้ − ยอดระบบ"]
  B["ยอดที่นับได้"] --> V
  V --> Z{"ผลต่าง = 0?"}
  Z -- ใช่ --> OK["ไม่ต้องมีเหตุผล"]
  Z -- ไม่ --> RS["ต้องมีเหตุผล"]
  RS --> AP["รออนุมัติ: ยอดยังไม่เปลี่ยน"]
  AP --> ADJ["อนุมัติแล้วค่อยปรับ<br/>S15: หมูสยาม 3,000 → 2,850 g<br/>(A −100, B −50)"]
```

---

## 18. Ledger และสูตรยอดพร้อมใช้ (#04)

### 18.1 ประเภท movement

```mermaid
flowchart LR
  subgraph Plus["เพิ่มยอด"]
    OB["opening_balance<br/>ยอดตั้งต้น"]
    RC["receipt<br/>รับจากผู้ขาย"]
    TI["transfer_in<br/>รับโอน"]
    RV["reversal ของรายการตัด<br/>ยกเลิก POS"]
    RS["restock_inspected<br/>คืนเข้าที่ผ่านตรวจ"]
  end
  subgraph Minus["ลดยอด"]
    SL["sale<br/>ขายตามสูตร"]
    TO["transfer_out<br/>ส่งโอน"]
    WS["waste<br/>ของเสีย"]
  end
  subgraph Both["เพิ่มหรือลด"]
    CA["count_adjustment<br/>ปรับจากตรวจนับ"]
  end
  Plus & Minus & Both --> LED[("stock_movements<br/>เพิ่มได้อย่างเดียว<br/>ทุกแถวอ้างอิงเอกสารต้นทาง<br/>ล็อต ที่ตั้ง จำนวน มูลค่า เวลา ผู้ทำ")]
  LED --> AV["ยอดพร้อมใช้ต่อ site / location / ล็อต"]
```

### 18.2 สูตร (spec §6)

```mermaid
flowchart LR
  P["รับเข้า + รับโอน + กลับเข้าที่ผ่านตรวจ"] --> EQ(("ยอดพร้อมใช้"))
  M["− เบิก/ขาย − ส่งโอน − ของเสีย"] --> EQ
  A["± ปรับยอด"] --> EQ
  R["− ยอดที่กันไว้"] --> EQ
  EQ --> N["ไม่รวม in transit<br/>แยกรายสาขาและล็อต"]
```

---

## 19. Dashboard และการแจ้งเตือน (#14)

```mermaid
flowchart TD
  NOW["วันนี้ = app.today() (เวลาไทย)<br/>near_expiry_days = 2"] --> LOT{"ล็อตแต่ละล็อต"}
  LOT -- "expires_on < วันนี้" --> EXP["หมดอายุ (วิกฤต)<br/>ห้ามจัดส่ง/ตัด"]
  LOT -- "วันนี้ ≤ expires_on ≤ วันนี้+2" --> NEAR["ใกล้หมดอายุ (เตือน)"]
  LOT -- อื่น ๆ --> OKL["ปกติ"]

  ITEM["วัตถุดิบใน assortment ของ site<br/>(มีล็อตตั้งต้นที่ site นั้น)"] --> RP{"ยอดพร้อมใช้ < จุดสั่งซื้อ?<br/>คลังกลาง/สาขาใช้ค่าต่างกัน"}
  RP -- ใช่ --> LOW["ต่ำกว่าจุดสั่งซื้อ (เตือน)<br/>S07: หมูทองหล่อ 300 < 2,000"]

  subgraph Cards["การ์ดบน dashboard (กดดูที่มาได้)"]
    C1["ต่ำกว่าจุดสั่งซื้อ"]
    C2["ใกล้หมดอายุ / หมดอายุ"]
    C3["PO รออนุมัติ"]
    C4["โอนค้างรับ"]
    C5["POS ผิดพลาด"]
    C6["ของเสีย"]
  end
  EXP & NEAR --> C2
  LOW --> C1
  RLS["RLS: ผู้จัดการสาขาเห็นเฉพาะสาขาตน<br/>ผู้บริหารเห็นทั้งหมด"] -.-> Cards
```

---

## 20. รายงานและ CSV (#15)

```mermaid
flowchart LR
  F["ตัวกรอง: site × ช่วงวันที่ / business date"] --> R1["รายงานการซื้อ<br/>(จากการรับของ)"]
  F --> R2["รายงานการใช้ตาม POS"]
  F --> R3["รายงานของเสีย<br/>ตามประเภท/สาเหตุ"]
  F --> R4["ผลต่างการตรวจนับ"]
  R1 & R2 & R3 & R4 --> T["ตาราง: จำนวน (หน่วยฐาน + หน่วยแสดงผล)<br/>มูลค่าจากต้นทุนล็อตที่ตัดจริง"]
  T --> CSV["ส่งออก CSV<br/>UTF-8 BOM (Excel ภาษาไทย)<br/>ตรงกับตารางบนจอ"]
  RLS["RLS ตาม site"] -.-> T
```

**นอก MVP:** food cost % ต้องแสดง coverage ของข้อมูล และ gross margin ไม่ใช่ net profit (spec §6) ทั้งสองอย่างอยู่ในระยะต่อไป

---

## 21. Flow การพัฒนา

### 21.1 ลำดับ ticket (dependency graph)

```mermaid
flowchart LR
  T01["01 โครงแอป ✅"] --> T02["02 ตั้งค่า site/ผู้ใช้ ✅"]
  T01 --> T03["03 วัตถุดิบ ✅"]
  T03 --> T04["04 ledger + ล็อต"]
  T03 --> T05["05 PO + อนุมัติ"]
  T03 --> T06["06 สูตร + เมนู POS"]
  T04 --> T07["07 รับของ"]
  T05 --> T07
  T04 --> T08["08 เติมสาขา"]
  T04 --> T09["09 POS ingest"]
  T06 --> T09
  T04 --> T10["10 ของเสีย"]
  T04 --> T11["11 ตรวจนับ"]
  T09 --> T12["12 exception queue"]
  T09 --> T13["13 ยกเลิก/คืน"]
  T10 --> T13
  T05 --> T14["14 Dashboard"]
  T08 --> T14
  T10 --> T14
  T12 --> T14
  T07 --> T15["15 รายงาน + CSV"]
  T09 --> T15
  T10 --> T15
  T11 --> T15
```

### 21.2 Pipeline ต่อ ticket (workflow `mvp-fanout`)

```mermaid
flowchart TD
  G{"blocker ทุกตัว merge แล้ว?"} -- ไม่ --> WAIT["รอ"]
  G -- "blocker ล้มเหลว" --> SKIP["ข้าม + รายงาน"]
  G -- ใช่ --> SLOT["รอ slot (ทำพร้อมกันสูงสุด 3)"]
  SLOT --> WT["git worktree ใหม่จาก main<br/>.superset/setup.sh: install, พอร์ต, Supabase stack ของตัวเอง, seed"]
  WT --> IMP["implement ตาม /implement-ticket<br/>tracer bullet → ขยายครบทุกเกณฑ์<br/>pnpm db:reset && pnpm verify && pnpm e2e"]
  IMP --> REV["review คู่ขนาน<br/>access-reviewer (ทุก ticket)<br/>ledger-reviewer (ticket ที่เปลี่ยนสต็อก)"]
  REV --> NEED{"มี finding high/medium<br/>หรือ verify ไม่ผ่าน?"}
  NEED -- ใช่ --> FIX["fix ใน worktree + เทสต์ + commit"]
  NEED -- ไม่ --> MERGE
  FIX --> MERGE["merge เข้า main ทีละ ticket<br/>แก้ conflict ตามกติกา<br/>db:reset + db:types + verify + e2e"]
  MERGE --> OK{"เขียวทั้งหมด?"}
  OK -- ใช่ --> CLEAN["หยุด stack + ลบ worktree<br/>ปลดล็อก ticket ถัดไป"]
  OK -- ไม่ --> INT["แก้ integration บน main"] --> MERGE
```

### 21.3 สภาพแวดล้อมต่อ worktree

```mermaid
flowchart LR
  subgraph Main["main checkout"]
    M1["พอร์ต dev 3907"]
    M2["Supabase slot 58<br/>api 55581 · db 55582"]
  end
  subgraph WT1["worktree ticket A"]
    A1["พอร์ต dev ของตัวเอง<br/>.superset/.port"]
    A2["Supabase slot ของตัวเอง<br/>.supabase-local.json"]
  end
  subgraph WT2["worktree ticket B"]
    B1["พอร์ต dev ของตัวเอง"]
    B2["Supabase slot ของตัวเอง"]
  end
  SB["pnpm sb ...<br/>ใส่ project id + พอร์ตของ worktree<br/>เขียน .env.local"] --> A2 & B2 & M2
  NOTE["ไม่มี worktree ไหนใช้ฐานข้อมูลหรือพอร์ตร่วมกัน"] -.-> WT1 & WT2
```
