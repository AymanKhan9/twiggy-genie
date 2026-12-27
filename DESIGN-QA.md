# Twiggy Genie design review

The baseline was e725c2a on main and the live contest site. The review branch is `design/twiggy-table`. All redesign captures use the local application. No production publish is part of this review.

## Evidence and method

Each frame is a Chromium screenshot, taken after scrolling to the corresponding story position or using the indicated control. Desktop is 1440 × 900 and phone is 390 × 844. Additional widths are 1280, 1024, 768 and 360. The screenshot index links 254 live, local baseline and redesign frames. The final UI commit is 021b773. Asha in Bengaluru, her ₹500 budget and peanut allergy, a spicy search under ₹300 and a ₹272 Kadai Paneer from Tadka Cafe 73 provide a common scenario. A fresh demo account was used per run. Order times and IDs vary.

To avoid model variability, the comparison writes the same opening chat using the app’s chat API with the actual search response. The dish buttons, cart mutations, server preview, one-time approval, order and event stream are real demo flows. A controlled streaming tool input holds the menu search open for measurement. A delayed 503 is intentional for loading and retry. Refusal uses a real blocked chicken roll request. The ₹544 budget test stops after the first approval returns the expected 409 and checks that the second approval can be abandoned. The photos of individual dishes are generated illustrations. The thali, dosa and tiffin are existing project assets. Menu names, prices, timings and warnings come from the product.

## Rendered QA against DESIGN.md

| Element | Expected | Actual in audit or review | Fix and verification |
|---|---|---|---|
| Cover | One two-line headline and visible action | Mobile navigation vanished, plate touched the viewport edge | Restored both links and inset the thali. Checked desktop and phone. |
| Menu | Real, legible counts and one subject | Dense faint chips, then a clipped pan | Five keyboard-selectable stages, count and real sample listing. Reframed the kadai and checked all three scroll positions. |
| Conversation and order proof | Group related decisions | Widely separated turns and tiny desktop screenshot | Paired each request and result. Expanded checks work at phone size. |
| Sign-in | Reachable forms and clear sample profiles | The phone banner pushed credentials below the fold | Kept the desktop dosa and used the phone height for both modes. |
| Empty chat | Starter prompts align with rules | Inconsistent arrow alignment and hidden mobile rules | Width-aligned rows, edit action, and explicit budget test label. |
| Recommendations | Distinct dishes, prices and allergy info | Duplicate-looking rice, incorrect dot colour and stale add buttons | Grouped only matching diet and allergen data, labelled actual timing and cost options, retained unique IDs, synchronised cart counts. |
| Cart and review | Separate review and affirmative action | Similar states and inverted basket | Quantity controls on cart, explicit Edit cart in review, lock header, full address, exact price and second approval warning. |
| Tracking | Readable state with minimal duplication | One isolated dot, identical receipt details and competing buttons | Sequential timeline, estimated time, demo notice, desktop receipt and earlier suggestions disclosure. |
| Keyboard and touch | Visible focus and reachable drawers | Composer focus ambiguous, drawer background interactive | 3px focus rings, inert background and Escape. Checked dish, quantity, placement and cancellation controls. |
| Failure and refusal | Clear reason and safe recovery | Repeated refusal and no retry | Edit and retry restores the draft for review. No automatic replay of orders. Blocked dishes offer another search. |
| Motion and performance | No motion required to reach information | Scroll-only storytelling and heavy photo sheet | Buttons work with reduced motion. Individual WebP images load on demand. |
| Small type | Readable at 1x | Small Anek labels lost dots | Geist for controls and body, Anek for display. Consistent sheet headers and tabular prices. |
| Menu load and Add | Stable rows and tap targets | Second photo shifted 44px on mobile. Add grew by 11px on desktop. | Controlled streaming search and recorded menu data produced matching first two row, photo and button rectangles through loading, results and cart at 390 and 1440. All actions are 44px tall. |
| Budget exception | A separate intentional approval | Repeated input at the initial coordinates could hit the next action | Placed Edit cart between approvals and moved keyboard focus to the alert. Repeated Enter and tap sent only the initial request. |

## Independent scoring

Each provider inspected real still frames. State changes are visible, but a still cannot establish animation timing. Scores are the reviewers’ own. Gemini 4 Neon was requested as `gemini-4-neon` and executed by the provider as `gemini-4-neon-high`.

| Round | Reviewer | Overall | Originality | Hierarchy | Type and colour | Food fit | Polish | Mobile |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | Opus 5.6 | 6.7 | 6.5 | 7 | 7 | 7 | 5.5 | 7 |
| 1 | Gemini 4 Neon | 5.8 | 6.5 | 6 | 6.5 | 6 | 4.5 | 5 |
| 2 | Opus 5.6 | 7.9 | 8 | 7.7 | 7.4 | 8.7 | 7.5 | 8.1 |
| 2 | Gemini 4 Neon | 7.8 | 8.5 | 7.5 | 7.5 | 8.5 | 7 | 7.5 |
| 3 | Opus 5.6 | 8.6 | 8.7 | 8.5 | 8.8 | 9.1 | 8.3 | 8.6 |
| 3 | Gemini 4 Neon | 8.4 | 8.8 | 8.5 | 8 | 9 | 8.3 | 8.2 |
| 4 | Opus 5.6 | 8.3 | 8.4 | 8.1 | 8.3 | 9 | 8 | 8.4 |
| 4 | Gemini 4 Neon | 8.1 | 8.8 | 7.8 | 8 | 8.7 | 7.9 | 8.1 |
| 5 | Opus 5.6 | 8.8 | 8.7 | 8.8 | 9 | 9.2 | 8.6 | 8.8 |
| 5 | Gemini 4 Neon | 8.8 | 9 | 8.8 | 9 | 9.2 | 8.5 | 8.8 |
| 6 | Opus 5.6 | 8.6 | 8.6 | 8.5 | 8.8 | 9.1 | 8.4 | 8.7 |
| 6 | Gemini 4 Neon | 8.6 | 9 | 8.5 | 8.5 | 9 | 8.5 | 8.5 |
| 7 | Opus 5.6 | 8.1 | 8.2 | 7.9 | 8.6 | 8.5 | 7.7 | 8 |
| 7 | Gemini 4 Neon | 7.7 | 8.5 | 7.5 | 8.5 | 7.5 | 8 | 7.2 |
| 8 | Opus 5.6 | 8.8 | 9 | 8.7 | 9 | 9.2 | 8.4 | 8.8 |
| 8 | Gemini 4 Neon | 8.5 | 9 | 8.5 | 9 | 9 | 7.5 | 8.5 |
| 9 | Opus 5.6 | 8.8 | 8.8 | 8.7 | 9 | 9.3 | 8.5 | 8.8 |
| 9 | Gemini 4 Neon | 9.4 | 9.5 | 9.2 | 9.6 | 9.7 | 9.4 | 9.1 |
| 10 | Opus 5.6 | 8.7 | 8.7 | 8.7 | 8.8 | 9.2 | 8.4 | 8.8 |
| 10 | Gemini 4 Neon | 9.1 | 9.2 | 9 | 9.2 | 9.4 | 8.9 | 9.1 |
| 11 | Opus 5.6 | 9.1 | 9.1 | 9.1 | 9.2 | 9.5 | 8.9 | 9.1 |
| 11 | Gemini 4 Neon | 9.3 | 9.5 | 9.2 | 9.4 | 9.5 | 9.2 | 9.3 |
| 12 | Opus 5.6 | 8.8 | 8.7 | 8.8 | 9.1 | 9.3 | 8.6 | 8.9 |
| 12 | Gemini 4 Neon | 9.2 | 9.5 | 9.2 | 9.3 | 9.4 | 9.1 | 9 |
| 13 | Opus 5.6 | 8.6 | 8.5 | 8.6 | 8.8 | 9 | 8.4 | 8.7 |
| 13 | Gemini 4 Neon | 8.6 | 9 | 8.5 | 8.5 | 9 | 8.5 | 8.5 |
| 14 | Opus 5.6 | 8.6 | 8.5 | 8.6 | 8.8 | 9.2 | 8.4 | 8.6 |
| 14 | Gemini 4 Neon | 8.8 | 9 | 8.8 | 9 | 9.2 | 8.7 | 8.5 |
| 15 | Opus 5.6 | 9.0 | 8.8 | 9 | 9.1 | 9.4 | 8.9 | 9.1 |
| 15 | Gemini 4 Neon | 9.2 | 9.4 | 9.1 | 9.3 | 9.5 | 9.2 | 9 |

## What the reviews changed

1. Replaced the empty rail with rules and a receipt. Brought the thali into chat. Added allergy information, cart feedback, a genuine review step with Edit cart, an explicit demo notice, a full timeline, keyboard drawer handling and error recovery. Restored mobile navigation, corrected the basket rotation and made the login form reachable on a phone.
2. Switched small text to Geist, aligned starter rows, reframed the kadai, connected timeline stages, split receipt and tracking information on desktop, brought food rules onto mobile, and made loading and retry controls clearer.
3. Added a calculated over-budget amount, different second-approval copy, a more readable wordmark, a mobile rules shortcut, and a grouped listing for different prices. Broke the menu image sheet into individual, lazy-loaded WebP files.
4. Compared delivery times and prices in the same listing. Made desktop rules editable, unified modal typography, removed the cropped phone login banner, and folded earlier recommendations after an order. Kept both the delivery estimate and the current step.
5. Aligned recommendation thumbnails at the top, shortened spice, search and preparation labels, moved order details below the timeline, and folded the successful search transcript after an order. Reduced sidebar repetition when the rules ticket is visible. Matched header heights, capitalised allergen names and equalised profile field widths.
6. Both reviewers flagged the mobile gap above the greeting, the orphaned budget and the scale of the kadai. Tightened all three. Restored editable food rules above current mobile results, balanced long names, ran price options across the full row and labelled the count as options. Restored the receipt’s delivery line and dish weight, aligned the address, added space above Cancel and shortened duplicate warning copy. The overage amount, review, second approval and button with total remain explicit.
7. The reviewers saw small photos, disconnected rice options, an understated delivery estimate and repeat-tap risk at the second approval. Moved the thali to the greeting, increased dish image sizes, pinned mobile food rules, grouped the two rice offers, added the food photo and estimate to tracking, and moved the second approval below Edit cart.
8. Aligned the Add buttons, masked the timeline markers, changed the over-budget first action to Continue with the total, and kept repeat taps from closing the warning. Added two loading rows and kept the mobile budget with its preceding word. Moved Cancel beside the demo notice to keep the chat visible.
9. Both reviewers caught an overhanging rice group. Inset all four actions equally. Reused the confirmation item row for the receipt. Separated the mobile total, restored the diet symbol for confirmed dishes and avoided breaking the demo notice mid-sentence. Kept the profile subtitle stable and varied the loading bar lengths.
10. Separated general pending chat from menu search, used the real button sizes in the menu placeholders and matched regular and variant text sizes. Restored known allergy details on the phone receipt. Removed the duplicate single-item photo from the desktop receipt and switched the completed header to mint.
11. Shared row structure between search loading and results and reserved space for wrapped titles and allergy notes. Fixed button growth after Add, simplified the confirmation footer and matched the dish allergen wording to discovery.
12. Applied the same allergen names to sign-in, profile, rules, dish notes and bill. Improved the contrast of the moving placeholders and brought the timeline closer to the estimate on desktop. Made the two approval instructions specific to their step and kept the excess in the header and the budget in the alert.
13. Darkened placeholder bars, restored mobile prep times, increased space between receipt details and removed the duplicate restaurant from desktop tracking. Matched demo wording and improved disabled New chat contrast.
14. Shortened the clipped follow-up prompt, restored 16px gutters on the 360px screen, made the model name legible during loading and unified punctuation on the demo notice.

## Decisions

- Preserve the two real dish IDs for the rice. No portion difference is recorded, so the labels compare actual timing and cost. Never make up a portion or discard a price.
- Keep the shared tiffin image on the sample profile page. It represents the service, not an individual food recommendation. Keep the large office order as a labelled budget test. Exact dish listings use matching images when available, otherwise a neutral bowl.
- Use the fully supported address and demo notice. Do not invent payment collection, guaranteed allergy safety or a kitchen cross-contact claim. Only the menu’s listed information is presented.
- Retain a readable control font on small bill headings and use the display family for dialogs. An active or keyboard-focused control retains feedback. On a failed message, the retry action restores the draft for review before any new submission.
- Preserve all safety messages and earlier controls. Only a successful search can fold. A confirmed order does not grant permission for another order.
- The order API omits the diet and allergy fields. For the most recent checkout in this tab, match the approved cart by order and dish ID. Omit the mark when reopening a session without that snapshot. Never infer dietary information from a dish name. The tracking panel displays the demo notice beside the receipt.
- Neon suggested widening the mobile rice tray. Keep the indent at 390px to associate both offers with their dish and align text with its name. At 384px and below the tray spans the row. Chromium measurements showed identical divider and tray right edges across all six widths.
- Retain the desktop columns so users can see history and the current bill while ordering. Kept the unfiltered backgrounds of the different dishes. Kept the phone sheet flush with the screen bottom. The desktop scallops indicate a loose receipt, while on a phone they would suggest a gap underneath a fixed control.
- Two placeholder rows allow space for the composer on small screens. Search results vary in number, title length and allergies. A third placeholder would still give a false impression of the count and could force extra scrolling.

## Final review

Both reviewers cleared the four issues from round 14. Neon would widen the rice options through 430px. At 390px the 12px gap fits the spacing scale, both times fit on one line and each action keeps its 44px target. The indent makes the relationship between both options and the single dish clear. We kept it. The narrower 360px capture shows the full-width layout.

Opus confirmed that the composer fits at both phone widths, the food rules align with the menu, the disabled selector stays readable and the demo copy matches. Its remaining suggestions were optional. The proof panel retains display typography for the example bill. The same Kadai Paneer connects discovery to the order, with consistent prices and photos. The compact quantity and plus control shows what is already in the cart. Its accessible name includes the action, price and count. The cart provides the full stepper.

## Checks

The final run used an isolated PostgreSQL instance with the project migration after a connection timeout on the configured database. The browser harness skips hidden lazy images when waiting for visible dishes. The suite passed 105 tests in 11 files. TypeScript and the Next production build passed. There is no project lint script. Oxlint reported three existing warnings in the chat API, native agent cleanup and hosted tests. The local Lighthouse landing audit scored 91 for performance and 100 for accessibility with zero layout shift. This is a lab sample, not a sitewide accessibility certification.
