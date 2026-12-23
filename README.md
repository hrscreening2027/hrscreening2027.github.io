# ACCEL HR Resume Screening

Screens a batch of resumes for one position, rates suitable candidates from 1 to 10 and saves the shortlist.
See [USER-GUIDE.md](USER-GUIDE.md) for how to use it.

**Open the app: https://hrscreening2027.github.io**

The app is a static page: `index.html`, `app.js`, `styles.css` and `icon.svg`, built from `src/`. There is no server: resumes, results and the API key stay in each user's browser, and resume content is sent only to the Claude API. **Never add resumes, reports or API keys to this repository.**

```
npm install
npm run build      # builds the page
npm test           # screening rules
npm run samples    # creates 38 fictional test files
npm run test:app   # drives the app in Chrome with a simulated API
node serve.mjs     # opens the app at http://localhost:4173
```

Pushing to `main` publishes the app through GitHub Pages.
