// Inter Display 600's advance for each character from space to tilde, in thousandths of an em, as Chromium measures
// it: Node knows whether a line of type fits before any browser opens.
const ADVANCE = [226, 238, 449, 617, 640, 906, 634, 266, 321, 321, 513, 646, 236, 439, 236, 351, 638, 380, 586, 613, 644, 591, 606, 539, 604, 606, 236, 239, 646, 646, 646, 553, 996, 693, 643, 725, 697, 599, 572, 734, 715, 250, 553, 668, 550, 882, 720, 748, 625, 748, 644, 640, 627, 704, 688, 981, 680, 674, 627, 321, 351, 321, 455, 468, 277, 541, 587, 544, 587, 553, 349, 587, 573, 232, 233, 536, 232, 869, 573, 570, 587, 587, 356, 505, 350, 573, 540, 796, 527, 540, 508, 421, 330, 421, 646];

/** The px `text` takes at `size`, tracked by `track` em. A character outside the table counts as a wide one. */
export const textWidth = (text, size, track = 0) =>
  [...text].reduce((w, ch) => w + (ADVANCE[ch.codePointAt(0) - 32] ?? (ch.codePointAt(0) > 0x2e80 ? 1000 : 700)) / 1000 + track, 0) * size;
