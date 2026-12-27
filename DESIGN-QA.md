# Twiggy Genie design review

The baseline was e725c2a on main and the live contest site. The review branch is `design/twiggy-table`. All redesign captures use the local application. No production publish is part of this review.

## Evidence and method

Each frame is a Chromium screenshot, taken after scrolling to the corresponding story position or using the indicated control. Desktop is 1440 × 900 and phone is 390 × 844. Additional widths are 1280, 1024 and 768. Asha in Bengaluru, her ₹500 budget and peanut allergy, a spicy search under ₹300 and a ₹272 Kadai Paneer from Tadka Cafe 73 provide a common scenario. A fresh demo account was used per run. Order times and IDs vary.

To avoid model variability, the comparison writes the same opening chat using the app’s chat API with the actual search response. The dish buttons, cart mutations, server preview, one-time approval, order and event stream are real demo flows. A delayed 503 is intentional for loading and retry. Refusal uses a real blocked chicken roll request. The ₹544 budget test stops after the first approval returns the expected 409 and checks that the second approval can be abandoned. The photos of individual dishes are generated illustrations. The thali, dosa and tiffin are existing project assets. Menu names, prices, timings and warnings come from the product.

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

Both reviewers confirmed the improvements to tracking, price options and thumbnails. Neither gave 9 across all categories. The last scores refer to the round-six screenshots before the small fixes below. The final captures have no separate model rating.

## What the reviews changed

1. Replaced the empty rail with rules and a receipt. Brought the thali into chat. Added allergy information, cart feedback, a genuine review step with Edit cart, an explicit demo notice, a full timeline, keyboard drawer handling and error recovery. Restored mobile navigation, corrected the basket rotation and made the login form reachable on a phone.
2. Switched small text to Geist, aligned starter rows, reframed the kadai, connected timeline stages, split receipt and tracking information on desktop, brought food rules onto mobile, and made loading and retry controls clearer.
3. Added a calculated over-budget amount, different second-approval copy, a more readable wordmark, a mobile rules shortcut, and a grouped listing for different prices. Broke the menu image sheet into individual, lazy-loaded WebP files.
4. Compared delivery times and prices in the same listing. Made desktop rules editable, unified modal typography, removed the cropped phone login banner, and folded earlier recommendations after an order. Kept both the delivery estimate and the current step.
5. Aligned recommendation thumbnails at the top, shortened spice, search and preparation labels, moved order details below the timeline, and folded the successful search transcript after an order. Reduced sidebar repetition when the rules ticket is visible. Matched header heights, capitalised allergen names and equalised profile field widths.

6. Both reviewers flagged the mobile gap above the greeting, the orphaned budget and the scale of the kadai. Tightened all three. Restored editable food rules above current mobile results, balanced long names, ran price options across the full row and labelled the count as options. Restored the receipt’s delivery line and dish weight, aligned the address, added space above Cancel and shortened duplicate warning copy. The overage amount, review, second approval and button with total remain explicit.

## Decisions

- Preserve the two real dish IDs for the rice. No portion difference is recorded, so the labels compare actual timing and cost. Never make up a portion or discard a price.
- Keep the shared tiffin image on the sample profile page. It represents the service, not an individual food recommendation. Keep the large office order as a labelled budget test. Exact dish listings use matching images when available, otherwise a neutral bowl.
- Use the fully supported address and demo notice. Do not invent payment collection, guaranteed allergy safety or a kitchen cross-contact claim. Only the menu’s listed information is presented.
- Retain a readable control font on small bill headings and use the display family for dialogs. An active or keyboard-focused control retains feedback. On a failed message, the retry action restores the draft for review before any new submission.
- Preserve all safety messages and earlier controls. Only a successful search can fold. A confirmed order does not grant permission for another order.
- Gemini suggested a diet symbol and another demo notice on the receipt. The stored order response has no diet field. The menu and cart have it, so they display the symbol. Inferring it on the receipt would be unsafe. The tracking panel already displays the demo notice beside the receipt.

## Checks

The final run used an isolated PostgreSQL instance with the project migration after a connection timeout on the configured database. The browser harness skips hidden lazy images when waiting for visible dishes. The suite passed 105 tests in 11 files. TypeScript and the Next production build passed. There is no project lint script. Oxlint reported three existing warnings in the chat API, native agent cleanup and hosted tests. The local Lighthouse landing audit scored 91 for performance and 100 for accessibility with zero layout shift. This is a lab sample, not a sitewide accessibility certification.
