# HistoLab: practical histology

A local-first exam workspace populated exclusively from the five PDFs in the supplied `practical data.zip`. No external atlas, third-party exam photographs, generated micrographs, or general-purpose question bank is used.

## Course content

- **Practical cells:** All 60 identification pages. Page 1 has two separately labeled photographs, Active and Inactive, producing 61 timed slides. Original printed headings are the answer keys. The untitled euchromatic-nucleus scan is matched to page 4 of `PRACTICAL HISTO 1.pdf`.
- **Practical questions:** All 37 photographic/diagram plates in `practical cells exam questions .pdf`, separated into 114 short-answer prompts. Every one of the 30 corresponding reference question plates is already present. Cross-references are recorded without repeating the questions.
- **Oral sheet:** All 45 scientific terms and 45 true/false statements from `oral_sheet_No_Answers.pdf`. Answers and corrections come from `oral sheet ansewred.pdf`.

The question and reference PDFs both end without a vascular answer key. The four prompts on question pages 44 and 45 are retained for written review, explicitly labeled ungraded, and excluded from percentage scores. No missing keys have been invented. The site question on page 11 uses the handwritten site on that page, not the mismatched printed answer to that subquestion. The duplicated arrow-color wording on page 28 is disambiguated using the two numbered pointers.

## Source traceability

Original PDFs are stored byte-for-byte in `public/course/pdfs`. `src/course/sources.json` records original filenames, pages, sizes, and file digests. The prepared bank is `src/course/bank.json`.

Every displayed specimen has a source PDF and a page number. `public/course/provenance.json` records the original for each crop and the practical-question crosswalk. Scans are rotated upright and cropped to exclude headings and handwritten answers. Selected low-clarity or annotated pictures use the matching field in the supplied reference. Native source arrows and figure markings are kept. Thumbnails are derived from those same images, not from an external source.

To reproduce the bundled bank, extract the five original PDFs into `.course-input/`, install PyMuPDF and Pillow in a local Python environment, and run `python scripts/build_course.py`. Python is not required to run the website.

## Configurable exams

Each section opens in setup, without starting a timer. Choose the exam length and press **Start exam**: slides for cell identification, photos for the written practical, or questions for the oral exam. Cell identification uses one photo, a typed label, and 60 seconds per slide. Oral exams are text-only and self-paced. Results and answer keys are revealed after the exam, not between questions.

Practical questions are **paper exams**. The exam-length number counts **photos**, not questions. Each selected photo brings all of its own questions, so a ten-photo exam may contain twenty or more questions. Each slide has a single 60-second timer for all its questions; exam duration is therefore the number of selected photos. A mandatory pre-start warning and paper-and-pen confirmation explain the time limit and that there are no on-screen answer boxes.

At the end of a paper exam, the student compares each written answer with the PDF key, explicitly marks it Right or Wrong, and then saves the report. The app does not pretend to read or grade handwriting. Every keyed response must be marked; the four prompts without printed keys are excluded from the score. Completed reports have All, Wrong, Right, and (when relevant) Ungraded filters.

## Adaptive selection

`src/examEngine.ts` forms photo stations first, then selects an exact number of stations without repetition. In the paper section, one station is one photo. Missed material is prioritized; unseen questions and one or two previously correct reminders are reserved when the number of photos and available bank permit. Whole photo groups can bring additional correct parts with a missed part. If the unseen pool is exhausted, previously seen material fills the remaining slots. When the chosen number of photos cannot fit every missed question, remaining misses stay in the retry pool.

Learning records distinguish questions actually shown from questions merely scheduled. Finishing early scores only visited stations, including the current one. Latest completed right/wrong outcomes drive later selections independently per section. Existing completed course sessions seed the learner record. Exam queues, drafts, remaining time, and paper marks survive refresh, with running exams restored paused.

## Practice and file handling

On expiration, the current typed draft is saved and the next selected slide opens. Case, typographic apostrophes, and extra whitespace are normalized; the identification label's words, spelling, and word order must match. The oral section also accepts alternatives explicitly printed in its answer key. The timer waits for the specimen to load and pauses when inspecting an enlarged image, opening a dialog, or leaving the tab.

Course materials shows the original documents and provides direct links to the local PDFs. Additional ZIP/PDF imports are processed on-device. Only PDF entries are used; loose image files and URLs are not accepted. New questions require a source page. Replacing a photo retains its original answer key and records the new photo's source. Source files, edits, and history stay in the browser's device storage. Earlier sample-atlas sessions are not loaded.

## Run and check

```sh
npm install
npm run dev
npx tsc --noEmit
npm run build
```

The React entry point is `src/App.tsx`. Run `npm run preview` for the production site. Browser tests use `npx playwright test tests/workspace.spec.ts --workers=1` against a running server; set `TEST_BASE_URL` for a production preview. Font and PDF-renderer licenses are retained in `public/fonts` and `public/pdf`.

## Publish with GitHub Pages

The `Deploy to GitHub Pages` workflow builds the app and publishes it whenever a commit is pushed to `main`. In the repository's **Settings → Pages**, select **GitHub Actions** as the build and deployment source. After the workflow completes, the site is available at `https://<owner>.github.io/<repository>/`.

The app and its public assets use relative URLs so they work from the repository's project Pages URL. The `histology-practical-exam-application.zip` archive and `.course-input/` source folder are excluded from Git.

## Build the Windows desktop installer

On Windows, run `npm install` and then `npm run desktop:installer`. The installer is written to `release/HistoLab-Setup-1.0.0.exe`. It bundles the built app and course photos; exam progress and imported materials are stored locally on that computer. This desktop build is separate from GitHub Pages and does not replace the shareable website.
and the link to see the work https://abdelrhman914.github.io/histology-practical-exam/
