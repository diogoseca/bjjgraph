// THE SPACE ABOVE THE MOVES (v1.432.0 a test of two pages; v1.435.0 the page): the map takes what the row of moves leaves, the current video peeks
// out under the moves, and the question comes after it. Joined to the app's own file by build.mjs, because the map's first frame is composed for
// it (`_readerBand`). The order under the moves is the reader's (`layoutNow`).
//
// THE NUMBERS STAND HERE AND NOWHERE ELSE, a row for a window over 640 px wide and one for a phone:
//   peek   px of the video over the window's bottom; the map takes the rest (46: its name)
//   ask    the question: "moves" right under the moves, "video" after the video, "off" not shown while it asks
//   video  its width where the article has two columns: "right" the right one, "mid" 640 px in the middle, "full" as wide as the moves
export const NG_FOLD = { pc: { peek: 46, ask: "video", video: "full" }, phone: { peek: 46, ask: "video", video: "full" } };
