# Architecture

The workflow has 52 nodes: 22 Code, 15 HTTP Request, 5 IF, 4 Data Table (Zoho tokens), 2 AI Agents with their chat
models, 1 Wait and the webhook. The code lives in [`src/`](../src/): 15 numbered node scripts (`00`–`03`, `07`–`15`;
*00c Verify* runs in two nodes) plus six small helpers in [`src/n8n-only/`](../src/n8n-only/). Each script is bundled
with its `//#include`s by [`build_node.js`](../src/build_node.js). The biggest node, *Build Layout Model*, is about
358 KB in production (smaller here, because the company tables and CAD drawings are removed).

```mermaid
flowchart TD
  W[Webhook] --> T[Zoho token] --> D1[Download last artwork PDF] --> E1[Extractor /extract]
  E1 --> PL[Download + parse PIL .docx] --> QQ[Download + parse QQF .docx]
  QQ --> R0[00 Resolve From Artwork]
  R0 --> P0[00b Prep PIL Extract] --> IF1{need AI?}
  IF1 -- yes --> A1[PIL Extract AI] --> V1[00c Verify] --> IF2{anything rejected<br/>or missing?}
  IF2 -- yes --> A2[PIL Retry AI] --> V2[00c Verify, pass 2]
  IF1 -- no --> N1
  IF2 -- no --> N1
  V2 --> N1[01 Normalise Spec] --> M[02 Build Layout Model] --> H[03 Render HTML]
  H --> F0[07 Resolve Folder] --> FK{folder known?}
  FK -- no --> F9[09 Folder from record] --> NM
  FK -- yes --> NM[08 Name Artwork File]
  NM --> RV[HTML + QQF + PIL to my<br/>quick code-only review]
  RV --> PDF[Convert to PDF<br/>Chromium on Catalyst] --> CK[11 Check PDF] --> UPQ{Upload PDF?}
  UPQ -- yes --> UP[Upload to WorkDrive]
  UP --> EN[13–15 English reference copy<br/>best effort]
  EN --> CM[10 Build Link Comment] --> ZC[Creator comment<br/>+ AI_Creation_Url]
  EN --> Q12[12 Build review payload<br/>trigger disabled]
```

## 1. Input

The Zoho Creator webhook carries the request (see the synthetic [`config/sample-webhook.json`](../config/sample-webhook.json)):

| Field | Used for |
|---|---|
| `product_name`, `spanish`, `dosage_form`, `composition` | Trade name (Spanish on the pack), dosage-form family, composition block |
| `art_components[]` | One row per component: `component`, `style`, `tracks`, `length` / `width` / `height` |
| `packing`, `pack_type`, `shelf_life_months`, `d_code` | Unit line, foil style, shelf life, barcode |
| `drc_registrations[].registration_records[]` | Registration number per market |
| `presentation`, `product_use_type` | Hospital legend |
| PIL / QQF download URLs + flags, last artwork PDF URL | The documents below |
| `art_folder_id` / record id | Where the PDF goes |

The whole payload is also forwarded to the quick review (§7).

## 2. Documents (code)

* **Leaflet (PIL) and formula (QQF)** are Word files. They are unzipped and parsed in JavaScript
  ([`src/n8n-only/`](../src/n8n-only/)) into numbered paragraphs and table rows. The Spanish PIL is preferred.
* **The last approved artwork**, if there is one, goes to the extractor service (`/extract`). *00 Resolve From Artwork*
  takes from it only what the request doesn't carry (a size, a container volume, a route). Values taken from it are
  recorded as assumptions in the run report. Sizes that had to be estimated, because neither the request nor the
  artwork had them, are listed in the Zoho comment under "SIZES ESTIMATED".

## 3. Leaflet facts: AI with verbatim checks

Injections need facts that exist nowhere but the leaflet: the route (I.V. / I.M.), the diluent and the reconstitution
amounts. Spanish ingredient names are requested for almost every product, so the AI step runs on most requests.

* *00b Prep PIL Extract* asks only for the fields that are missing, with an exact JSON shape. Rule: *"Never invent or
  calculate values: copy numbers and words exactly as written in the leaflet."* With no Spanish leaflet, names are
  translated without evidence and marked as such.
* The model (**DeepSeek V4 Flash**, temperature 0, through an n8n AI Agent) returns each value with its **evidence**:
  the sentences copied from the leaflet.
* *00c Verify* checks:
  * every evidence sentence is found in the normalised leaflet text;
  * the route is one of `I.V.`, `I.M.`, `I.M./I.V.`, and its quote mentions a vein or a muscle;
  * the diluent's numbers appear inside its quote;
  * for reconstitution, the strength must appear in the leaflet next to its unit; a volume or % not found in the quote
    is set to empty rather than accepted.

  A route or diluent without a matching quote is rejected with a reason. An ingredient name with a failed quote is
  kept as an unverified AI name; the composition then uses the built-in dictionary first.
* Rejected or missing fields go to **one** targeted retry (*PIL Retry AI*). The second *Verify* pass merges both
  answers.
* After the AI, *01 Normalise* still tries simpler sources: route keywords ("intraven" / "intramuscul") in the
  leaflet, a diluent pattern, the route printed on the last artwork. Only then does it print `[VÍA]` or the
  reconstitution template with blanks, and list it in the Zoho comment.

## 4. Normalise (one spec object)

*01 Normalise Spec* builds the single object every builder reads:
* components with their sizes;
* the dosage-form family: liquid vs dry-powder injection is decided from the dosage form and the product name;
* the composition exactly as the QQF writes it;
* legends, registrations, the barcode (EAN check digit computed), and the hospital / prescription lines.

Composition names fall back in order: the record's Spanish, the leaflet's Spanish name, a built-in dictionary (INN,
International Nonproprietary Names, and excipient names), then the AI translation marked unverified. Defaults the
request doesn't set (for example a standard carton size, extra registration markets, an insert page) are recorded in
the run report.

## 5. Layout model (one builder per component)

*02 Build Layout Model* is the core. It doesn't draw. It produces a **model**: pages, each holding positioned blocks
(text runs, lines, rectangles, barcodes, logo boxes, dimension lines) in millimetres. The renderer draws only that
model. The mandatory excipient declaration is built here, from the SOP table.

| Builder | Produces |
|---|---|
| [`carton.js`](../src/builders/carton.js) | Outer / mono / inner carton dielines: Side Open, Top Open–Bottom Paste, one-row wide cartons, stacked cream cartons. Pasting side, tuck flaps, faces in SOP order, composition table, registrations, barcode, address, dimension lines |
| [`foil.js`](../src/builders/foil.js) | Blister / strip foil: print zone, repeat, multi-track split, per-track orientation, stereo-print box, cavity drawing |
| [`label.js`](../src/builders/label.js) | Bottle / vial sticker labels, ampoule labels, infusion labels; sizes from the request, else estimated and flagged |
| [`insert.js`](../src/builders/insert.js) | The patient insert: always 2 pages, 148 mm wide (base 148 × 210 on an A4 sheet), body text 5 pt. When the leaflet is long, both pages grow in length so the text fits |
| [`tube.js`](../src/builders/tube.js), [`sachet.js`](../src/builders/sachet.js) | Laminated tube flat sheet (height = π × diameter), sachet and inner sachet |
| [`container.js`](../src/builders/container.js) | Container drawing end page for ampoules / vials, generated from a dimension chart |

Shared pieces in [`lib/`](../src/lib/):
* **Text fitting** without a browser: per-glyph Calibri widths in the carton and insert builders, a character-class
  approximation for the others. Minimum 3 pt (5 pt in the insert). A label that can't fit at 3 pt is built with
  overlapping text and its "fits" check fails.
* **Stacked text blocks** ([`stack.js`](../src/lib/stack.js)).
* **SOP legends and declaration tables** (placeholders in this repo).
* **Indexed blocks for the English copy** ([`en_blocks.js`](../src/lib/en_blocks.js)).

**Self-checks.** Every builder reports rule-style checks in the run report. Rule ids such as `1-13` are the review
workflow's query ids, so a failed self-check names the same rule the reviewer would. Examples:
* "all text inside the inner line";
* "header 1-13 180 x 48 mm";
* "text of both pages == PIL text (344 words printed / 344 expected)".

Some checks are fixed by construction and always report `true` (equal page sizes, column layout). Failures go into
the Zoho comment.

## 6. Render and PDF

* *03 Render HTML* writes one page per component (two for the insert), each with its own CSS page size. Two rules keep
  the PDF machine-readable by the review's extractor:
  * the header is drawn as stroked cell rectangles;
  * there is no page background, because a white page rectangle was read as a shape.
* Fonts are Calibri for all printed text and Arial only for dieline annotations, the only two the SOP allows.
* *Convert to PDF* posts the HTML to the extractor service's `/html-to-pdf`: Chromium in Docker on Zoho Catalyst
  AppSail, honouring the CSS page sizes. The service lives in the
  [review repo](https://github.com/Paras22Negi/N8N-Artwork-Compliance-Review/tree/main/extractor).
* *11 Check PDF* is a gate: the page count and page sizes must match the model and the file must be complete.
  Otherwise nothing is uploaded.
* Why PDF and not HTML: designers finish the artwork in **CorelDRAW**, which imports a PDF as editable vectors but
  reads HTML as plain text.

## 7. Output

* **WorkDrive:** the PDF goes to the record's art folder (from the request, or looked up from the record when the
  request has no folder), named `<Product>_AC<ref>_Spanish_<code>.pdf`. A re-run overwrites the same file.
* **Zoho Creator:** a comment row (stage "Artwork Creation") lists:
  * estimated sizes;
  * leaflet facts that couldn't be proven;
  * failed self-checks.

  The `AI_Creation_Url` field gets the file's permalink (and `AI_Creation_ENG` the English copy's, when there is one).
* **Quick review:** before the PDF step the HTML, with the formula and leaflet text, is posted to my quick code-only
  review, a separate n8n workflow (not included in this repo) that returns a basic rules report with no AI cost.
  This workflow doesn't wait for its answer: 30 s timeout, errors ignored. The full AI review ([review repo](https://github.com/Paras22Negi/N8N-Artwork-Compliance-Review))
  runs on the final CorelDRAW artwork; a direct trigger to it exists here but is disabled.
* **English reference copy:** runs after every upload, best effort.
  * Every component except the insert is translated by an HTTP call to OpenRouter (DeepSeek V4 Flash, temperature 0,
    `max_tokens` 40,000) in batches of 70 text blocks, with fixed SOP legends pinned.
  * The English text is swapped into the same HTML and blocks shrink to fit; up to 10 % of blocks may stay Spanish.
  * Its gate checks only that the file is complete and the page count; then it is uploaded as a second PDF.
  * The Creator comment is posted after this branch finishes.

## AI vs code

| AI (one model: DeepSeek V4 Flash, temperature 0) | Code |
|---|---|
| Leaflet facts: route, diluent, reconstitution, Spanish names, each with a quote from the leaflet | Verifying the quotes, fallbacks when they fail |
| English reference copy | Document parsing, normalisation, every layout decision, fitting, rendering, PDF gate, upload, comments |

## Known gaps

* A failed PDF gate is silent: *Upload PDF?* has no false branch, so the run ends with no Creator comment.
* The *Review token → Get Art Queries → 12* branch still runs on every execution although its trigger is disabled.

## Testing without paying for runs

Each live creation uses the Catalyst service. Testing therefore runs locally:
* the same scripts are replayed on saved requests and saved upstream outputs (like [`tools/run_local.js`](../tools/run_local.js));
* the HTML is diffed between versions;
* the review's own rule code is run on the generated PDF and on the approved artwork side by side (see
  [EVOLUTION.md](EVOLUTION.md)).
