# ACCEL HR Resume Screening

A free tool that screens a batch of resumes for one position, rates suitable candidates from 1 to 10 and saves the shortlist or a client pack without contact details.
See [USER-GUIDE.md](USER-GUIDE.md) for how to use it.

**Open the app: https://hrscreening2027.github.io**

The app is a static page: `index.html`, `app.js`, `styles.css`, `icon.svg` and `vendor/`, built from `src/`. There is no server. Resumes are read inside the browser with word lists and patterns (`src/rules.js`), and scans with Tesseract. They are held in memory only and are gone when the tab closes. The browser stores only the position forms and settings. **Never add resumes, reports or API keys to this repository.**

Optional, off by default: a user can choose Claude AI in Settings with their own paid API key. Only then are resumes sent to the Claude API.

```
npm install
npm run build      # builds the page
npm test           # screening rules, resume styles, professions and Client Pack privacy
npm run samples    # creates 38 fictional test files
npm run test:app   # reads designed PDFs and drives the app in Chrome
node serve.mjs     # opens the app at http://localhost:4173
```

Pushing to `main` publishes the app through GitHub Pages.
