// Plana's FAQ: fixed questions with fixed answers. No AI, no network, nothing is sent anywhere, and there is no limit on how often it is used.
// The answers come from what the archive itself says about itself (its Learn page, its menu, its footer). Keep them short: they appear in a very small bubble.
// point: a control she shows (by pointing at it) while the answer is on the screen, see point.js. She never presses it.
// go: the part of the archive Plana offers to take the visitor to ("Want me to take you there?"). It is one of the menu's own destinations, see go() in talk.js.

export const FAQ = [
  { q: 'What is this archive?', a: 'A small personal archive of images, music and notes. A space for things worth keeping.', go: 'learn' },
  { q: 'Who made it?', a: 'Cvechz collects and publishes everything here.', go: 'profile' },
  { q: 'What can I explore?', a: 'Images, music and notes. Switch between them with the tabs, newest first.', point: 'tabs' },
  { q: 'What is Learn?', a: 'A short guide to the archive: the feed, search, music, notes and getting around.', go: 'learn' },
  { q: 'What is Studio?', a: 'Search by title, artist, note text or tag, and filter by images, music or notes.', go: 'studio' },
  { q: 'How do I get around?', a: 'The menu at the top opens Feed, Studio, Profile, Learn and Support. The tabs switch between images, music and notes.', point: 'menu' },
  { q: 'How do I contact Cvechz?', a: 'Policies & Support has the contact details.', go: 'support' },
];

// the visitor-facing names of the places a question can lead to, used in the "take you there" button's label
export const PLACES = { learn: 'Learn', profile: 'Profile', studio: 'Studio', support: 'Policies & Support' };
