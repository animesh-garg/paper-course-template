# paper-course-template

A printed-paper static course website template for university courses. It generates a fast, accessible syllabus, lecture schedule, reading list, homework timeline, and optional interactive labs page from one JavaScript manifest (`site/course.mjs`) with zero runtime dependencies.

[Live demo](https://animesh-garg.github.io/paper-course-template/)

![Course website preview](docs/screenshot.png)

It works in two modes:

1. Standalone course website (zero `npm install`): link PDFs, Keynote exports, Google Slides, lecture notes, or recordings directly in `site/course.mjs` and run `node scripts/build-site.mjs`.
2. Paired with [slidev-theme-paper](https://github.com/animesh-garg/slidev-theme-paper): add Slidev decks (`L01.md`, `L02.md`, ...) in the repository root and run `npm run build:all` to build every deck and link them automatically from the course page.

## Quick start (standalone, zero dependencies)

Click "Use this template" on GitHub (or clone the repository), edit `site/course.mjs`, and build `dist/index.html`:

```bash
node scripts/build-site.mjs
```

Preview locally with any static file server:

```bash
python3 -m http.server -d dist 8000
```

If you do not plan to use Slidev decks, delete `L01.md`, `references.bib`, and `package.json`. The included GitHub Actions workflow (`.github/workflows/pages.yml`) detects standalone mode automatically and deploys `dist/` to GitHub Pages without running `npm install`.

## Quick start (with Slidev + `slidev-theme-paper`)

```bash
npm install
npm run dev -- L01        # Live Slidev preview
npm run build:all         # Build every L*.md deck and dist/index.html
npm run export -- L01 --format pdf
```

When `slidev-theme-paper` is installed, `scripts/build-site.mjs` reads `node_modules/slidev-theme-paper/styles/tokens.css` automatically so the course website and slide decks always share the exact same color tokens.

## Configuring a course

All syllabus text, modules, lectures, homework dates, and grading live in `site/course.mjs`:

- `sections` and `sectionTimes` enable a section switcher above the lecture table that remembers the student's choice in `localStorage` and reveals section-specific dates and deadlines.
- Each lecture entry supports `slides` (a local PDF path or external URL, or omitted to auto-link a local `L01.md` Slidev deck), `notes`, `video`, `reading`, `question`, `fact`, and optional `plays` (browser interactives placed in `worlds/<name>/view.js`).
- Printing the course page automatically expands every lecture's summary panel.

## License

MIT
