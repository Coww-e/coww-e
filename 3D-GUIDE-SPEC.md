# Cvechz 3D Guide — Build Specification

> Planning document only. This file describes the requested feature; it does not implement it.
> Preserve the existing archive. Do not redesign, replace, simplify, or modify existing sections unless explicitly requested.

## Goal

Add an animated, interactive 3D female guide who feels like a small character living inside the Cvechz archive. She should have personality, spatial awareness, interface awareness, and a separate conversational layer.

The archive remains the main experience. The character must never obstruct normal browsing or delay navigation.

## Non-negotiable project constraints

- Keep the existing website and its current design/functionality intact.
- Build the guide as an isolated, modular feature rather than rewriting the existing page.
- Do not modify unrelated sections or existing authentication, archive, music, note, photo, or navigation behaviour.
- No Supabase dependency for this feature.
- Do not use shadows: no cast shadows, baked shadows, fake CSS shadows beneath the character, or shadow effects on page elements.
- Use lightweight HTML/CSS for menus and message bubbles; use 3D only for the character and its movement.
- Never expose an AI API key in browser code or public repository files. AI requests must go through a secure server-side endpoint. Do not commit secrets.
- The feature must be tested on mobile, including mid-range Android devices.

## Character and animation

The site owner will provide a 3D character model, ideally a full-body rigged humanoid GLB/GLTF. The owner may provide an AI API key separately for the AI features, through a secure configuration method.

The implementation must not assume the supplied model already contains animation clips. Claude should handle the animation-production/integration work: source or create compatible motion clips, retarget them to the supplied rig where needed, and integrate them into a reusable animation controller. Use appropriate tools such as Blender and compatible animation libraries/services where useful.

Desired animation states include:
- Idle / relaxed standing
- Sitting / resting
- Walking
- Running
- Dancing
- Hello / waving / “hiee”
- Fistbump gesture
- Looking around / noticing something
- Pointing or gesturing toward a menu item
- Smooth transitions between states

Avoid abrupt animation cuts. Reuse one character model and animation system; do not load a separate character model for every action.

## Spatial behaviour and page awareness

The character should be able to move around the visible page, rather than being permanently fixed in one corner.

Movement preferences:
- Prefer empty whitespace for running, walking, and roaming.
- She may sit or rest on/near music cards and note cards when it is visually safe.
- She may briefly visit photo areas only rarely.
- She must avoid note-reading popups and should not stand on top of important text, controls, images, or interactive targets.
- She should not obscure content or intercept clicks meant for the website.
- She can stay seated/idle for a while instead of moving constantly.
- Movement should look intentional, with sensible paths and pauses rather than random wandering.

The system should understand page geometry and current UI state. Use measured element bounds / safe zones and re-evaluate when the page scrolls, resizes, or opens a popup. Respect stacking order and pointer events so the archive remains usable.

## Menu awareness

When a navigation/menu panel opens, the character should notice it and become more interested in that area:
- Move or run toward the open menu when there is a safe route.
- Approach the menu or a relevant item without covering its label or blocking taps.
- Look toward, point at, or briefly gesture toward the available options.
- Recognize the relevant sections: Profile, Support, Learn, and Studio.
- If the visitor selects a section, respond naturally to the transition where appropriate.
- Never delay, prevent, or hijack the visitor's navigation.

## Two-part intelligence

### Built-in behaviour brain (no AI required)

This should handle:
- Animation selection and transitions.
- Spatial awareness and safe movement.
- Menu and section detection.
- Awareness of cards, photos, and popups.
- Idle behaviour, greetings, cooldowns, and repeat prevention.
- Context rules for when to stay quiet or move.

### AI language brain

AI is used only for:
- “A lil Text Help”.
- Short contextual messages when appropriate.
- Brief visitor-facing conversational responses.

Keep AI separate from the real-time rendering and animation loop. Do not call the AI for ordinary movement, animation decisions, menu detection, or FAQ answers.

## Guide menu and visitor flows

When the visitor taps the character, show a compact menu.

### Initial menu

Only these two options should appear:
1. FAQ
2. A lil Text Help

Do not show Support initially.

### FAQ — fully predefined, no AI

- FAQ content and answers are fixed, authored content stored in the website.
- FAQ must work without an AI API call.
- Each answer should be short.
- Where relevant, ask whether the visitor wants to go to the related section.
- If they choose Yes, navigate to the relevant section.
- If they choose No, remain where they are.
- FAQ is not subject to the 10-message text-help limit.

### A lil Text Help — AI-powered

- Use a small, compact conversation panel, not a full-page or oversized chat interface.
- Maximum 40 words per AI response.
- Maximum 10 visitor messages per session.
- Count visitor messages, not assistant responses.
- Enforce the limit in a trustworthy server-side/session mechanism, not only by hiding a frontend option.
- After the visitor sends the 10th message, stop accepting further text-help messages and remove/disable “A lil Text Help”.
- Show this exact message without shortening it: **“Your message limit has been reached.”**
- After the limit, Support appears in place of A lil Text Help. FAQ remains available.

### Support — appears only after the 10-message limit

- Do not show Support in the initial menu.
- Reveal Support only after the visitor reaches the text-help limit.
- When selected, use concise wording: **“Wanna contact Cvechz?”**
- Yes reveals the owner's Instagram username (the owner will provide it).
- No closes the prompt / leaves the visitor where they are.

## Contextual popups and microcopy

The guide may occasionally show short, context-aware messages. Examples:
- Learn section: “Ssup, how’s ur learning going?”
- Music: “Nice track, huh?”
- Notes: “Something worth remembering?”
- General archive: “Exploring everything?”
- First visit: “Hiee, welcome in!”

These are examples, not mandatory repeated notifications. Avoid spam:
- Trigger messages based on meaningful context, not constant timers.
- Use cooldowns and session-level repeat prevention.
- Keep messages relevant to the active section or visitor action.
- The guide should remain quiet when the visitor is focused or dismisses her.

## Popup and UI sizing

- Every popup should size itself to its content; avoid oversized fixed width/height.
- Use the smallest comfortable padding and compact spacing.
- Short messages should produce small popups.
- Longer answers may expand only as much as needed, with sensible maximum dimensions on mobile.
- Use concise wording and only essential actions.
- Preserve the exact message “Your message limit has been reached.”
- Keep the interface visually consistent with the existing Cvechz archive.

## Performance and accessibility

- Prioritize smooth operation on mid-range Android phones.
- Optimize the model, skeleton, textures, and animation assets.
- Reuse the same model and animation mixer.
- Avoid expensive real-time lighting and all shadow rendering.
- Pause or reduce rendering when the page is hidden or the character is off-screen/idle.
- Use demand-based or adaptive rendering where practical.
- Reduce render resolution / animation complexity on weaker devices.
- Lazy-load the character and animation assets; provide a graceful fallback if WebGL or 3D loading fails.
- Ensure the guide never blocks essential controls, links, scrolling, or taps.
- Respect reduced-motion preferences where practical.
- Keep AI networking independent from the render loop; handle errors and loading states quietly.

## Suggested implementation order

1. Inspect the existing repository and current page structure before coding.
2. Identify safe areas, menu elements, cards, photo regions, and popup/dialog states.
3. Confirm the supplied model's format, rig, scale, orientation, and licensing.
4. Prepare/retarget the animation clips and build the animation controller.
5. Add the isolated 3D rendering layer with zero shadows and mobile performance controls.
6. Implement spatial movement and menu awareness.
7. Add the character tap menu, predefined FAQ, and navigation behaviour.
8. Add AI-backed “A lil Text Help” through a secure server-side endpoint and enforce the 10-message session limit.
9. Add post-limit Support and contextual microcopy.
10. Test mobile performance, pointer interaction, accessibility, and regressions.

## Acceptance checklist

- [ ] Existing archive design and functionality remain unchanged outside the new guide feature.
- [ ] One supplied character model supports all required animation states.
- [ ] Character can sit, walk, run, dance, wave, greet, and fistbump.
- [ ] Character prefers empty space and avoids important content and note popups.
- [ ] Character can notice and approach open Profile, Support, Learn, and Studio menus.
- [ ] Menu interactions and navigation are never blocked.
- [ ] No shadows of any kind are rendered.
- [ ] FAQ is predefined and makes no AI calls.
- [ ] Initial menu contains only FAQ and A lil Text Help.
- [ ] AI responses are at most 40 words.
- [ ] Text help allows at most 10 visitor messages per session.
- [ ] Exact limit message is “Your message limit has been reached.”
- [ ] Support appears only after the 10-message limit.
- [ ] Support prompt says “Wanna contact Cvechz?”
- [ ] Popups are compact and content-sized.
- [ ] No API secret is exposed in client-side code or committed files.
- [ ] No Supabase dependency is introduced.
- [ ] Mobile performance and existing archive regressions are tested.
