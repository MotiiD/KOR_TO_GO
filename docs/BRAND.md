# Brand

## Fonts

- **Headings:** Inter, weight 600.
- **Body:** Inter, weight 400.
- **Numbers:** JetBrains Mono for scores, costs and round numbers.
- Bundle both through `@fontsource`. No font CDN.

## Colors

- **Brand**: Navy `#1E3A8A`, white text. The panel header and brand marks.
- **Action**: Blue `#2563EB`, white text. Buttons and links.
- **Pass**: Green `#16A34A`, white text. A score of 80 or more, and "Target reached" and "File ready".
- **Close**: Amber `#D97706`, ink `#0F172A` text. A score of 60–79, "Best of 5 rounds", "Cost limit reached" and every "Needs your approval" flag.
- **Low**: Red `#DC2626`, white text. A score below 60, "Failed" and errors.
- **Ink:** `#0F172A` on light surfaces, `#E2E8F0` on dark surfaces.
- States in progress (Reading job, Tailoring, Scoring) use Action blue. Ready uses ink on the panel surface.

## Surfaces

- **Light:** page `#F8FAFC`, panels `#FFFFFF`, borders 1px `#E2E8F0`.
- **Dark:** page `#0F172A`, panels `#1E293B`, borders 1px `#334155`.
- 8px corner radius, no shadows. Follow the system's light or dark setting.

## Avoid

- Gradients, emojis and exclamation marks.
- More than one Action button per screen.
- Color as the only signal. Always show the score or the label next to the color.

## Tone

- Plain and short: `Round 3 of 5: 74/100`, `Cost: $0.034`, `2 skills need your approval`.
- US English.
- Money in US dollars with 3 decimals: `$0.034`.
- Dates as `2 Dec 2026`.
