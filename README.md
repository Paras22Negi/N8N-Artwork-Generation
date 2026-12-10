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
