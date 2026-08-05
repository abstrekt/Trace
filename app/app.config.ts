export default defineAppConfig({
  ui: {
    colors: {
      // Deep cobalt (see the --color-cobalt-* ramp in main.css) instead of a
      // stock hue — reads as an instrument panel, not a marketing site, and
      // stays visually clear of the success/warning/error hues used for
      // status coding.
      primary: 'cobalt',
      neutral: 'zinc',
    },
  },
})
