// THE FIRST PICTURE OF EVERY PAGE (v1.425.0): while the app is on its way, the outline of its own map stands where the map will stand, on
// the map's own colour. One style and no element, so a reader without script and a crawler get the page as it was, and it is under
// everything. It holds only under data-variant="neural", as the loader's hide rule does (variant.inline.ts): an app that fails to load
// clears that, the article comes back, and the outline goes with it. It is kept over the router's soft navigations (spa-preserve),
// where the app mounts again. Under reduced motion only the colour stands: the map comes up at the place then, not where the outline is.
//
// The place is the map's first camera: its middle on the middle of the screen, 2.3 maps to the screen's width; a 100 % wide square,
// hung half a square above the middle (`fixed` would be shorter, and iOS does not honour it on a background). The picture is made and
// checked by tests/opening_outline.test.mjs. BROWSERS KEEP IT FOR HOURS (static/_headers): a new picture takes a new name.
// Not under components/, where every file is frozen, and at most 290 bytes: what prescript.js had left under its line.
// (An inline copy of the picture would be on the screen 0.15 to 0.5 s sooner on a slow phone, and does not fit that line.)
document.head.insertAdjacentHTML(
  "beforeend",
  "<style spa-preserve>html[data-variant=neural] body{background:#1a1a2e url(/static/opening/outline2.svg)50% calc(50dvh - 50vw)/100% no-repeat}@media(prefers-reduced-motion){body{background-image:none!important}}</style>",
)
