# Brand

## Fonts

- **Headings:** Inter, weight 600.
- **Body:** Inter, weight 400.
- **Numbers:** JetBrains Mono for scores, costs and round numbers.
- Bundle both through `@fontsource`. No font CDN.

## Colors

- **Brand**: Navy `#1E3A8A`, white text. The panel header and brand marks.
- **Violet** `#7C3AED`: the second brand color. Used only in the header and button gradients and the section markers, never to carry a state.
- **Action**: Blue `#2563EB`, white text. Buttons and links.
- **Pass**: Green `#16A34A`, white text. A score of 80 or more, and "Target reached" and "File ready".
- **Close**: Amber `#D97706`, ink `#0F172A` text. A score of 60–79, "Best of 5 rounds", "Cost limit reached" and every "Needs your approval" flag.
- **Low**: Red `#DC2626`, white text. A score below 60, "Failed" and errors.
- **Ink:** `#0F172A` on light surfaces, `#E2E8F0` on dark surfaces. Secondary text is `#475569` on light and `#94A3B8` on dark.
- States in progress (Reading job, Tailoring, Scoring) use Action blue. Ready uses ink on the panel surface.

## Surfaces

- **Light:** page `#F4F6FD`, panels `#FFFFFF`, tint `#EEF2FF` (hover, selected tab, table header), borders 1px `#E2E8F0`.
- **Dark:** page `#0B1120`, panels `#162033`, tint `#1C2A4A`, borders 1px `#2B3B57`.
- 12px corner radius on cards, 8px on buttons and fields. Soft shadows on cards and the tab bar, a little deeper on hover. Follow the system's light or dark setting.
- Header: a navy-to-violet gradient with the logo mark and a one-line tagline. Tabs carry a line icon above the label. The selected tab is tinted and underlined in Action blue.
- Primary button: a blue-to-indigo gradient. Fields get a blue focus ring, and keyboard focus on buttons and tabs is a 2px outline.
- The result card has a top band in the score color and a ring showing the score. Each run round has a bar in the score color. Section titles have a short blue-to-violet marker.
- Icons are inline line SVG with `aria-hidden`, always next to a text label. Motion is a slow pulse on in-progress badges and short hover transitions, all off under `prefers-reduced-motion`.

## Avoid

- Emojis and exclamation marks. Gradients only where listed above, never behind body text.
- More than one Action button per screen.
- Color as the only signal. Always show the score or the label next to the color.

## Tone

- Plain and short: `Round 3 of 5: 74/100`, `Cost: $0.034`, `2 skills need your approval`.
- US English.
- Money in US dollars with 3 decimals: `$0.034`.
- Dates as `2 Dec 2026`.
