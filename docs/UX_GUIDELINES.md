# Simple screens guideline

ASH is used every day by the owner and one or two employees (a cashier and a storekeeper), on a desktop computer and on a phone or tablet. They are busy at a shop counter, not reading manuals. Every screen in every phase follows these rules. ASH confirmed the choices behind them on 8 December 2026.

This guideline changes how screens look and behave. It never changes a business rule, a permission or the database. If simplifying a screen seems to need one of those, ask ASH first.

## 1. One job per screen

- Each page answers one question or does one job, such as "add an item", "receive a purchase invoice" or "how much do we owe this supplier".
- The page title names that job in plain Egyptian Arabic. Add a description line under it only when the job is unclear without it, and keep it to one short sentence.
- The page's main action is one primary button beside the title. Other actions are secondary buttons, or sit lower on the page inside a closed section.

## 2. Getting around

- The menu bar (`AppNav`, from `src/app/workspace/layout.tsx`) sits at the top of every signed-in page. It shows the menu button on the right, the logo (back to home), the notifications bell and the employee's name. On a computer the name opens the account menu: change password, recovery codes for the manager, and sign out.
- The sections the employee may use are in a side drawer that the menu button opens, on every screen size, so the bar fits however many sections an employee has. The drawer also holds the account links and sign out.
- A section appears only if the employee may use it. Do not show locked buttons. The server still checks every page and command.
- Inside a section, a row of tabs (`SectionTabs`, from the section's `layout.tsx`) lists its pages, for example items, stock count and labels. Keep at most five tabs. Put rarely used pages under the section's settings.
- A long detail page splits into tabs kept in `?tab=` (`PageTabs`). The first tab holds what people open the page for. History and rare actions go in later tabs.
- Detail pages have one back link to their list. Pages reached from the menu or tabs need no back link.

## 3. Home screen

- Big buttons for the daily jobs (`NavTile`), only those the employee may do, each with a short line of at most five words.
- Above them, at most four numbers for today (`StatTile`). Each number opens the list behind it. Today they are items running low, money owed to suppliers, unpaid purchase invoices and open purchase orders.
- No permission lists, role explanations or technical details on the home screen.

## 4. Lists

- Show the name, the one or two numbers people act on, and a status badge. Everything else lives on the detail page. Tables have at most five columns, except account statements; extra facts go as a small grey line under the main value.
- Put a search box above any list that can grow past one screen. Filters are a few chips, not dropdowns, when there are four or fewer choices.
- Every search is forgiving and live: use `LiveSearch` (list pages) or `SuggestInput` (pickers inside forms) with `src/lib/search.ts`, or the database's `search_customers` / `search_products`. The list follows the box as people type (no search button), names from existing data are suggested under the box, and partial words, any word order, one typo, and Arabic letter variants (أ/إ/ا, ة/ه, ى/ي) still match.
- Lists of things (items, suppliers, counts) are rows of cards that wrap on a phone. Wide tables scroll sideways only when the numbers must line up, such as statements.
- An empty list shows one friendly sentence and the button to add the first entry.

## 5. Forms

- Show only the must-have fields. Put optional fields in a closed "تفاصيل أكثر" section (`MoreDetails`). Fields inside it still save with the form.
- Use sensible defaults, so most forms can be saved after filling two or three fields.
- One column on a phone and at most two on a desktop.
- Labels are short. A hint is one small line under the field, never a paragraph. Rules that need a paragraph go inside a closed `MoreDetails` titled with the question they answer.
- Never make people type what the system already knows. Serial numbers being sold or issued are picked from the serials in stock (`SerialPicker`, filled in automatically to match the quantity); scanning a serial in the cashier's search adds the item with that serial.
- Rare or risky actions (corrections, returns, write-offs, imports) sit in their own closed section or tab, never open by default.

## 6. Words

- Plain Egyptian Arabic for everything the user sees. No codes, English words or technical terms such as SKU, FIFO or base unit. Say «كود الصنف», «حسب تاريخ الاستلام» and «الوحدة».
- Numbers and money use Arabic-Egyptian formatting, and money always shows the currency (ج.م).
- Success and error messages are one short sentence that says what happened and what to do next.

## 7. Look

- Reuse the shared components in `src/components`: `WorkspaceShell`, `AppNav`, `SectionTabs`, `PageTabs`, `NavTile`, `StatTile`, `MoreDetails`, `Badge`, `StatusMessage` and `buttonClass`. Do not build one-off styles for a page.
- Leave generous spacing. Touch targets are at least 44 pixels high (`min-h-11`).
- Use color for meaning only: green for done or paid, amber for attention, red for a problem or money owed.
- Every screen works in light and dark mode. Use only the theme colors in `src/app/globals.css` (`bg-card`, `text-primary`, `text-muted-foreground`, `text-destructive-foreground` and so on), never fixed colors such as `bg-white`, `text-black` or a hex value. Paper (receipts, labels, print pages) is the one place that stays black on white.

## 8. Checklist before a phase is done

- [ ] Each new page does one job and has one primary button.
- [ ] The page is in the menu bar or a section tab, and hidden from employees who lack permission.
- [ ] Lists show five columns or fewer and stay readable at phone width.
- [ ] Optional form fields are under «تفاصيل أكثر».
- [ ] All visible text is plain Arabic, with no codes or English.
- [ ] The page was checked at phone width (375 pixels) and desktop width.
- [ ] The page was checked in both light and dark mode.
