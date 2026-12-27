# Twiggy Genie

Read this before any UI change. Treat the landing as an Indian menu cover and the workspace as the open menu, with a tear-off bill. Anek Latin, turmeric, steel plates and direct Hinglish connect both. Use native CSS and Phosphor regular icons. Keep one light print theme even on dark devices.

## Audit and intent

At e725c2a the green-grey paper and pills made the chat feel disconnected from the strong thali. The 84-chip wall left faint names competing with the 22 matches. Oversized chat bubbles and a scaled desktop screenshot hid the decision to order. The mobile bill squeezed chat and composer together. Keep the thali, tiffin, voice, order timeline, expandable operations, and live menu counts. Move from variation/motion/density 6/6/5 to 7/5/4, quieter during ordering.

Keep /, /login, /welcome, /codex, /oauth/authorize, #rules, #mcp and #start, the wordmark, primary navigation, form names and page metadata. The existing title is Twiggy Genie with a separate login title. No custom OG image or structured data in the layout. Search ranking data unavailable.

## Tokens

- Ink #10201a, leaf #12503b for links, focus and actions. Turmeric #fdc41f is the single brand accent, always with dark ink. Ground #fffdf6, surface #fffffc, sunken #f5f1e5, tint #fff2ba, mint #e6f1e8. Muted #536058. Line #dddcd0 separates groups, edge #758175 outlines fields. Chilli #a8221a on #fff0ea for errors. Diet symbols retain their conventional colours. Use ink at 40% for scrims. Keep photos unfiltered.
- Anek Latin variable, 78% width and 800 for display with 0.04em word spacing. Geist at 400, 550 and 650 for body, actions, code and small titles so dots stay distinct at 1x. Proportional headings and tabular prices. Scale in px at root 16, metadata 14, body 16/18, leads 20/24, headings 28/32/40, page titles 48/56/64/80 and fluid cover 56 to 128. Body leading 1.45 to 1.5, display 0.96 to 1.05.
- All spacing in 4px units. Steps 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80, 96, 112, 128. Fluid gutters 20 to 80. Desktop canvas up to 1440, reading column 704. Hairlines 1px. Focus 3px offset 2px.
- Radii 8 for insets, 12 for photos and fields, 20 for sheets, full for actions, plates and switches. Allow 4px speech corners. Shadows in ink at 8% (0 8px 24px) for lifted controls, 16% (0 16px 48px) for dialogs and the thali. Layers 1 navigation, 2 scrim, 3 drawer, 4 menus, native dialogs above all.
- Ease cubic-bezier(.16,1,.3,1), 160ms feedback, 280ms entry, 480ms story. Animate opacity and transform only. Reduced motion removes movement and leaves all information reachable.

## Rules

### Landing story

Use one order from Asha’s first request through the bill. A turmeric cover, a cream menu, a leaf-green table and a torn paper bill mark each chapter. Draw the steaming bowl, chilli, curry leaves and brush strokes with the existing ink, leaf, chilli and paper colours. The folded cloth uses an 8px check. Use a fluid 64–144px cover title and 40–88px section headings in Anek. Set interactive copy and prices in Geist. Use the 4px scale for controls and gutters.

Let the plate rotate and meet the menu as the reader scrolls. Step through filters and bill revisions with native scrolling, or use the same controls by hand. Keep the story reversible. Use the 480ms story ease for the cover, 280ms for circular dish reveals and receipt updates, and 160ms for presses. Reduced motion and short viewports have static, selectable chapters. Never tie consent, sign-in or a cart write to reading progress.

Dish reveals use their own reversible ease. Keep them at 280ms, opening on cubic-bezier(.39,.575,.565,1) and closing on its mirror cubic-bezier(.435,0,.61,.425), so scrolling back replays the same circle in reverse. Switch the dish label at 140ms, when half the plate area shows. Show one label at a time and wait for the photo to decode.

Keep each finished request with its reply. A reply holds its size, weight, bowl and position when it moves into history. Only its colour eases, over 280ms. Set replies at 20px, 18px up to 1151px wide and 16px up to 896px, each on one line from 360px wide. End the chat at the headline's right edge on wide screens. Phones at least 360px wide and 720px tall keep all four pairs in fixed positions, with a compact bill below 840px. Smaller phones show only the current reply so the budget warning and approval keep their room.

At 7b99304 the photos blended during filtering, the request list looked like navigation and the plate turned edge-on for too long. Keep variation and density at 7 and 4. Raise landing motion to 6. Reveal the two headline lines 80ms apart, then draw the underline. The action stays available from first paint. Give the cloth, plate and garnishes separate travel. Use one opaque plate window for each dish change and roll only the counts and amounts that change. The active request is turmeric with a 4px speech corner. Below 360px keep room for a two-line reply. Always keep room for the budget warning. Keep the full route in light ink and trace it in leaf green as the scooter moves. Reserve paper grain for the bill so the flat ink colours stay true.

Use a short spring ease cubic-bezier(.2,1.4,.4,1) on releases and checks. Presses scale down by at most 4%. Keep shadows and paper grain static. Use native scroll timelines for continuous movement, transform and opacity for reveals, and one state update per step. Never trap scrolling. Reduced motion opens at the final match and the unapproved bill.

Do use real dishes, compact units, 44px targets, one primary action, natural language and visible focus. One illustrated order surface per task. Photograph only foods that match. Keep summary data visible and operational details expandable. On mobile let the bill open over chat with its own scroll. At narrow widths use the drawer.

Do not bury warnings, delivery, totals or explicit consent. Do not infer consent from navigation. Keep double confirmation, server checks, cart invalidation and refusal details intact. Avoid nested panels, extra decoration, generic feature tiles, decorative labels, faint ghosts and mixed icon styles.
