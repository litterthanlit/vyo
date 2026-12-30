# Project context for vyo

Copy this file into the target app's repo beside the skill, at `.cursor/skills/vyo/project-context.md` or `.claude/skills/vyo/project-context.md` and fill it in. The skill reads it before it writes the poster, and what you write here wins over what it infers. Leave a section blank to let the skill infer it.

## Product name (customer-facing)

<!-- e.g. Pantry. Use this on the poster, not the repo folder name -->

## Audience

<!-- client | pm | exec | general. Who will read the poster -->

## Tone

<!-- formal | friendly | investor-brief -->

## Main moment, the story

<!-- One sentence: the thing the product does that the poster should act out.
     e.g. "Pantry turns your recipes and leftovers into one week of dinners and a shopping list." -->

## Hot word (drawn silhouettes only)

<!-- The one word, or two-word phrase, that matters most. It is set in the accent colour.
     It must be one of the words in the picture. e.g. "leftovers" -->

## Frame preference

<!-- tiles | loose | swiss | signal. Tiles is the default: one object, part source and part colour tiles.
     Loose lets the field fill the sheet with a few words in its corners.
     Swiss adds a masthead and a footer with counts, notes and the not-built list.
     Signal is high-contrast: charcoal or paper, one signal colour, grotesque headline. -->

## Field preference

<!-- shape | wave | terrain | river | radial | sphere | scatter | shatter | glyph | bleed | slabs | spiral | contour.
     shape for one object that stands for the product (name it under "The picture"); the rest are generated.
     Wave is not the fallback. Leave blank and the skill picks: a drawn shape when one object fits the story,
     else an unused generated field (vyo shapes), never wave unless you write it here. -->

## Accent part

<!-- The part the poster is about, by its id from `vyo parts`. e.g. "area:lib/plan" -->

## The picture

<!-- Optional. Fill this only if you want a drawn silhouette: the shape field cuts it into the parts.
     One sentence describing the silhouette, and what it acts out.
     e.g. "An hourglass: everything we juggle in a week pours through one plan into a shopping list."
     Leave blank to let the skill invent one from the main moment. -->

## Terms to use

<!-- Product-specific words: "weekly plan", "pantry", "swap" -->

## Terms to avoid

<!-- e.g. internal codenames, the repo folder name if it differs from the product name -->

## Features that are not built yet

<!-- Features the code has that users cannot use yet. They go in the chat reply, and in the
     "Not built yet" line on a swiss poster.
     e.g. Stripe code exists but there is no checkout screen -->

## Additional context

<!-- Links to the playbook, Figma, Notion, or positioning docs -->
