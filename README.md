# Pharmaceutical Packaging Artwork Generator (n8n + JavaScript)

Production n8n workflow that **generates pharmaceutical packaging artwork** from a product request in Zoho Creator
(the company's low-code records app): carton dielines (the flat cut-and-fold layout), blister / strip foil, labels,
the two-page patient insert, tubes, sachets and container drawings. Designers used to build each of these in
CorelDRAW starting from a blank page. Now they get one PDF in Zoho WorkDrive with a page per component (two for the
insert), each at its real size with dimension lines and the spec header, ready to import into **CorelDRAW** and
finish. A link is written back to the record.

The layout is **plain code**. AI reads facts out of the patient information leaflet (PIL), and code checks those
answers against the leaflet before they can be printed. The acceptance test is the company's own artwork-review
workflow: the same SOP (standard operating procedure, the packaging rulebook) checks that approved artwork is judged by.

| Part | What it is |
|---|---|
| [`src/`](src/) | The workflow's code as readable modules: numbered node scripts, [`lib/`](src/lib/), one [builder](src/builders/) per component family, [`n8n-only/`](src/n8n-only/) helpers |
| [`src/build_node.js`](src/build_node.js) | Bundles a node script and its `//#include`s exactly as the n8n Code node runs it |
| [`workflows/artwork-creation.json`](workflows/artwork-creation.json) | The n8n workflow (52 nodes), sanitized, with Code nodes rebuilt from `src/` |
| [`tools/run_local.js`](tools/run_local.js) | Runs the code nodes locally, no n8n needed |
| [`config/`](config/) | A **fully synthetic** sample request and leaflet (fictional product, fake codes) |
| [`docs/`](docs/) | [Architecture](docs/ARCHITECTURE.md) · [How it evolved](docs/EVOLUTION.md) |

## Demo video

Illustrated walkthrough on the synthetic sample, plus redacted footage of a real run (2:54).

https://github.com/user-attachments/assets/6eefa27c-8fa0-42b9-a82b-525bede4ffee

## Try it

```bash
node tools/run_local.js          # config/sample-webhook.json + sample-pil.json -> out/sample.html
```

Open `out/sample.html` in Chrome and print to PDF (the pages carry their own CSS sizes). The run prints the
self-check report. Here is the synthetic sample's output:

| Outer carton | Foil (2 tracks + cavity drawing) | Insert, page 1 |
|---|---|---|
| ![carton](docs/img/sample-carton.png) | ![foil](docs/img/sample-foil.png) | ![insert](docs/img/sample-insert-p1.png) |

`[[...]]` markers (`[[SOP STORAGE LEGEND]]`, `[[SUBSTRATE SPEC]]`, `[[MANUFACTURER NAME]]`, `[[COUNTRY]]`) stand in for
company wording that isn't published, and the empty bar in the blue band is the logo frame
([what's a placeholder](#whats-a-placeholder)). "AC Reference" in each header is the artwork-change number.

## How it works

```mermaid
flowchart LR
  W[Zoho webhook<br/>record + components] --> X[Read the documents<br/>leaflet · formula · last artwork]
  X --> P[PIL facts<br/>AI + verbatim check]
  P --> N[Normalise<br/>one spec object]
  N --> M[Layout model<br/>one builder per component]
  M --> H[Render HTML<br/>one page per component]
  H --> R[HTML also sent to my<br/>quick code-only review]
  R --> F[PDF<br/>Chromium on Catalyst]
  F --> C{Check PDF}
  C -- pass --> U[WorkDrive upload<br/>+ Creator comment]
```

1. **One request, everything in it.** The webhook carries the record: product and Spanish names, dosage form,
   composition, shelf life, barcode, registrations, and one row per component with style, tracks and size.
2. **Documents are parsed in code.** The leaflet (PIL) and the product formula (QQF, the qualitative / quantitative
   formula) Word files are read in JavaScript. A previous artwork, if one exists, is read by the
   [extractor service](https://github.com/Paras22Negi/N8N-Artwork-Compliance-Review/tree/main/extractor) and only
   fills what the request leaves out. Those values are recorded as assumptions in the run report, and sizes that had
   to be estimated are listed in the Zoho comment.
3. **AI reads the leaflet, code decides.** For injections the route, the diluent and the reconstitution amounts come
   from the leaflet; for most products the AI also supplies Spanish ingredient names. The model must return a
   **word-for-word quote** with each answer. A route or diluent whose quote isn't in the leaflet is rejected, and the
   model is asked once more for only what's missing. After that, simpler code checks (keywords, the last artwork) take
   over, and if nothing is certain a blank template is printed and flagged. An ingredient name that can't be proven
   falls back to a dictionary, then to the AI's translation marked as unverified.
4. **A layout model, not a drawing.** Each builder (carton, foil, label, insert, tube, sachet, container) turns the
   spec into positioned blocks in millimetres. Text is fitted to Calibri character widths and never shrinks below
   3 pt (5 pt in the insert); if it still doesn't fit, the self-check fails and it is flagged. Each builder reports
   self-checks: text inside its panel, header position, logo ratio, and for the insert, the leaflet text printed word
   for word.
5. **HTML → PDF → CorelDRAW.** The HTML has one page per component at its exact size. Chromium on the extractor service
   (Docker on Zoho Catalyst, Zoho's app hosting) prints it to PDF, and a gate checks page count, page sizes and the file
   before upload.
6. **Back to Zoho.** The PDF goes to the record's WorkDrive folder, and a Creator comment lists estimated sizes,
   leaflet facts that couldn't be proven and failed self-checks.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Why code, not an image model

Printed packaging is regulated: exact sizes in millimetres, a minimum font size, mandatory wording in a fixed place,
and a file designers can edit as vectors in CorelDRAW. Code gives output that is the same every run and can be
checked rule by rule. AI is kept to the one job code can't do well, reading prose, and has to show its quote.

## Results (production)

| Metric | Value |
|---|---|
| Reliability and speed | 28 of 28 production (webhook) runs that n8n still keeps succeeded (Dec 7–10, 2026); median **55 s**, slowest 117 s |
| Against approved artwork | Generated artwork was printed to PDF and run through the **review workflow's own** extractor and non-AI rule code, next to the approved artwork. In 26 of 29 test products ours failed nothing the approved artwork didn't (Nov 20). The 3 exceptions had no leaflet on the record, and one of them also had a 34 × 22 mm label too small for the mandatory text |
| Ten real requests | Same rule code on ten real requests (Dec 1): **79** failed checks on the generated artwork vs **271** on the approved files. The review is strict, one rule couldn't be tested and centring is measured differently ([details](docs/EVOLUTION.md#7-ten-real-requests-loops-and-cost-14-dec)) |
| Coverage | 7 builders covering 11 component types: outer / mono / inner carton, blister and strip foil (multi-track), bottle / vial, ampoule and infusion labels, two-page insert, tube, sachet, container drawing |

## Tech

n8n · JavaScript (about 5,000 lines in modules, bundled into one Code node of ~358 KB in production) ·
DeepSeek V4 Flash via OpenRouter (leaflet facts and an English reference copy) · Python extractor + Chromium on Zoho
Catalyst AppSail (Docker) · Zoho Creator, WorkDrive · CorelDRAW (designers' import)

## Side note: experience and pathway

**First approach**
- Before writing any layout code I checked whether the artwork could be produced directly as a CorelDRAW file. CorelDRAW has no cloud API. It only offers desktop macros and a few young community MCP servers, all of which need the app open on Windows. The API-driven design tools I looked at (InDesign API, Illustrator scripting, Canva autofill) can't write CDR. So the workflow produces a vector PDF that designers import into CorelDRAW instead of a CDR file.
- The first AI step only read the diluent for dry-powder injections, through a plain HTTP call. The same day it became the general extract → verify → retry chain for route and diluent. In that first version, turning the model's reasoning off was what stopped the empty answers on a long leaflet. I then moved both calls to n8n AI Agent nodes so they match how my review workflow is built. In those nodes a larger output-token limit does the job that the reasoning switch did before.

**What broke in production**
- **Fonts CorelDRAW couldn't match.** The font names in the PDF were right, but CorelDRAW still asked for a missing font. The cause was the Chromium bundled with Playwright, which wrote every font as Type 3 on Linux. The PDF service now uses the Linux distribution's own Chromium, which embeds normal TrueType fonts, and its build fails if a test PDF contains a Type 3 font. Before that, PDF conversion failed on the host altogether. The host runs the container under a different home folder, and the browser had been installed where that folder couldn't find it. The smoke test now runs with the host's home folder.
- **Test runs overloaded the shared extractor.** Every creation run started the full AI review straight away, and the review's extractor ran on one instance that never scaled out. On one morning most of the extractor's timeouts came from creation test runs re-sending the same few artworks, and the real reviews caught in that queue had to be re-sent. I added a random 3–10 minute wait before the trigger, then switched the trigger off for testing.
- **Insert numbering disappeared.** Designers had to retype the list numbers on the insert after import. The PDF wasn't the problem: the leaflet reader ignored Word's automatic numbering, which Word stores apart from the paragraph text. The reader now rebuilds the bullets and numbers.
- **Two diluents, different answers.** One injectable's leaflet gives one diluent for intramuscular use and another for intravenous use, and the model picked a different one on different runs. My first fix told it to always take the intravenous one. That made runs consistent, but it dropped a line the approved carton has. The final fix was to stop picking. The carton now prints a bold "Reconstitución:" heading with one labelled line per route, like the approved carton. When a leaflet gives only a minimum or a range of volume, the line keeps its blanks and is flagged rather than filled in.
- **A "success" that didn't show.** The English PDF link went to its own record field and Zoho replied "Data Updated Successfully", yet the field looked empty. The report the workflow writes through didn't include that column. The fix was to add the column to the report in Zoho; the workflow itself didn't change.

**Trade-offs I chose**
- Where the SOP, the approved files and the review disagreed, I recorded one ruling per conflict instead of deciding run by run. Examples:
  - header text at 8 pt with a 1 pt border, as the review and the approved files use, instead of the SOP's outdated 11 pt / 0.5 pt;
  - narrow Top Open cartons skip an SOP width rule that is due to be corrected;
  - correct Spanish accents are kept even where the SOP leaves them out.
- I built two foil versions where turned tracks carried their dimensions with them: one turned the whole drawing, the other turned each track's slot. Then the packaging managers ruled that sizes stay fixed on the page. Both versions are still in the code, switched off.
- n8n has no built-in HTML-to-PDF node, and the community node sends the HTML to an outside paid service. I kept rendering on my own service, so the artwork stays in-house and each page keeps its own size.
- At first, test reviews of the generated PDFs went through the shared live AI review. That cost tokens, wrote reports onto real records, and its PDF extraction misread the structure of our generated PDFs, which gave wrong audits. So I stopped doing that and now send the HTML to my quick code-only review instead.

**What I learned**
- Deploy one node at a time. My script rebuilt the whole workflow from files, which would wipe changes made in the n8n editor, such as the Wait node. So I switched to patching single nodes, and I back up first, because saving an active workflow also publishes it.
- Many problems were data, not code: records with no Spanish formula or leaflet, requests with no component rows (only the insert gets built), and a 12-digit barcode. Document links in saved requests expire, so old runs can't be replayed live with their leaflets. The Zoho comment is where these gaps show up for someone to fix.

**Where it could go next**
- I set up nightly audit sessions that only propose changes. They check each day's runs against the SOP and the quick review and log findings to data tables. Their first findings included wrong verdicts in the quick review, which were then fixed, and real artwork gaps such as an undeclared sugar.
- Open items:
  - a company glossary for Spanish ingredient names, to replace the built-in dictionary;
  - rules that check the English copy (the quick review checks Spanish only);
  - a reconstitution template that accepts a volume range or a minimum, since several leaflets for one antibiotic class give no single volume.

## What's a placeholder

Everything company-specific is replaced, and the code still runs:

* **SOP wording and tables** (legends, excipient warnings, the declaration tables, the English glossary) keep their
  shape: the first entry stays with its values replaced, and the marker states the production entry count, e.g. `[[PLACEHOLDER: … Production table has 56 entries; shape kept, values removed.]]`.
* **Standard regulatory phrases** that appear on any pack in the market (for example "Agítese antes de usar") are kept.
* **The company logo** is a plain frame with the same proportions. **Traced container CAD drawings** and the supplier
  dimension charts are removed, so the container page prints "drawing missing" in the public build.
* **Manufacturer / distributor address, country, board grade, substrate specs** are `[[...]]` markers; product,
  record and artwork ids are `ExamplePharma`, `AC0000` or `#####`.
* **The house brand** is `ExamplePharma`, also inside a few regexes that split the trade name. Set it to your own brand.
* Hosts, Zoho app paths, folder and table ids are placeholders (`YOUR-...`). Credentials are references only.

The layout, fitting and checking logic is real. To reuse it, fill the SOP tables with your own SOP.

## Related

* [N8N-Artwork-Compliance-Review](https://github.com/Paras22Negi/N8N-Artwork-Compliance-Review): the AI review of
  the final artwork, and the extractor service this workflow uses for PDFs.
* [GPMI dossier review](https://github.com/Paras22Negi/N8N-GPMI-Dossier-Review) ·
  [EN→ES document translation](https://github.com/Paras22Negi/N8N-Dosier-Translation-workflow-EN--ES-)
