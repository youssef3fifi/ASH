# Project changelog

## 2026-12-11 · Loading screen

While a signed-in page is still loading, on first open or when moving to another page, a light loading screen («جاري التحميل…» with a turning circle) now shows under the menu bar instead of the old page or a blank space. It appears only if the page takes more than a moment, goes away as soon as the page is ready, follows light and dark mode, and does not turn when the device asks for less motion. Typing in a search box does not bring it up. No business rule, permission or database change.

## 2026-12-11 · Item count on the cashier screen

On the cashier screen, the small circle that shows how many of an item are in the invoice was cut off at the edge of the item list and covered the start of the item's name. It now sits beside the name inside the card, grows for bigger numbers, and the card itself is tinted while the item is in the invoice. Long names wrap instead of spilling out, and the price stays on one line. Works the same in light and dark mode. No business rule, permission or database change.

## 2026-12-11 · Dark mode

Every screen now has a dark look. The moon button in the menu bar (and «الوضع الغامق» in the side menu) switches between light and dark, and the choice stays on that device. Until someone picks, the device's own light or dark setting decides. Receipts, labels and printed reports stay black on white. No business rule, permission or database change.

## 2026-12-10 · Menu button and summary cards

The top menu bar no longer lists the sections, which overflowed on narrower screens. A menu button on the right opens them in a side drawer on every screen size. On the administrator's home screen, «ملخص الشغل» is now a set of cards centered on the page: one column on a phone, two on a small screen and three on a computer. No business rule, permission or database change.

## 2026-12-08 · Phase 5 financial foundation and point of sale

Added cashier shifts on the shared drawer with drawer-count differences for administrator review. Added the cashier screen with barcode search, price lists, discounts, service lines, customers, split payment with change and below-minimum approval. Sales invoices have one company-wide number, FIFO cost per line, idempotent checkout, revisions and cancellation. Receipts print at 58 or 80 mm. The funds page shows balances, count differences, price exceptions and settings. Applied on development. See the [Phase 5 guide](phases/05-financial-foundation-and-pos.md#implemented-on-8-december-2026).

## 2026-12-08 · Simpler screens for Phases 2 to 4

Added a menu bar to every signed-in page, tabs inside the inventory and purchasing sections, and a home screen with big buttons and today's numbers (items running low, money owed to suppliers, unpaid invoices, open purchase orders). The item and supplier pages split into tabs. The item list is now cards with search and filter chips. The item, supplier, purchase invoice and new employee forms show only the must-have fields and keep the rest under «تفاصيل أكثر». Business rules, permissions and the database are unchanged. The [simple screens guideline](UX_GUIDELINES.md) applies to every future phase.

## 2026-12-08 · Phase 4 purchasing and suppliers

Added suppliers, purchase orders, purchase invoices that receive stock at landed FIFO cost, all-or-nothing supplier payments with supplier credit, supplier statements, purchase returns and warranty claims, invoice corrections with revision history, and private attachments. Applied on development. See the [Phase 4 guide](phases/04-purchasing-and-suppliers.md#implemented-on-8-december-2026).

## 2026-12-06 · Phase 1 development environment

ASH designated its empty second Supabase project as the development environment. The build, unit tests and live connectivity check passed with its configuration. Phase 1 is complete. See the [Phase 1 guide](phases/01-project-foundation.md#verification).

## 2026-12-02 · Phase 1 foundation

Added the Next.js workspace, Arabic RTL cashier and technician previews, Supabase client configuration and automated checks. ASH selected Vercel for deployment. The [Phase 1 guide](phases/01-project-foundation.md#verification) records verification and the pending development integration check.

## 2026-12-02 · Documentation baseline

Preserved the supplied master specification, documented the architecture and conceptual data relationships, and linked ten phase guides to their prerequisites and acceptance scenarios. The repository records planned application behavior. Implementation evidence will be added as each phase is delivered.
