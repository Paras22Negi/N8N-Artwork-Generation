# How it evolved

Built from November to December 2026, as the counterpart of my [artwork review](https://github.com/Paras22Negi/N8N-Artwork-Compliance-Review).
The review checks artwork against the SOP; this workflow produces artwork that is meant to pass the review from the start.

## 1. The idea (mid November)

Designers built every carton, foil, label and insert in CorelDRAW from the SOP and the product documents. The plan
was to generate a file designers can import and finish, instead of starting from zero.

Decisions on day one (17 Nov):
* Use the **same Zoho webhook** the review already receives, so there is no new data feed.
* Put the **logic in Code nodes**, with AI only where nothing else works.
* Make the **HTML first** and the PDF later.
* Take the **review's own rules as the acceptance test**: "the artwork needs to clear all the queries the reviewer is
  reviewing".

The first design was based on evidence:
* 88 successful review executions covering 22 products;
* 8 approved artwork PDFs (more were pulled from WorkDrive for the tests in §3);
* the 70 review rules in use.

From those I worked out what an approved artwork set looks like: one page per component, each with its own size,
header and dimension lines.

## 2. Data first, then layout (17–20 Nov)

* The data had to come from the **records**, not from old PDFs. My reason: "what if there is no record or artwork
  for the product before this?". Reading a previous artwork stays as a fallback that fills gaps, recorded as
  assumptions.
* SOP and approved files disagreed in places. Each conflict was settled once and recorded: header position, header
  colours, panel order, which registration countries to print.
* The logo was extracted from an approved PDF as one vector path and scaled by a single factor, so its ratio matches
  the SOP's 15 : 3.5.

## 3. Proving it with the auditor's code (20 Nov)

There was no ground truth for "correct artwork", so I tested against the **review workflow's own code**:
1. The generated HTML is printed to PDF with Chrome.
2. That PDF goes through the review's PDF extractor.
3. The extractor output goes through the review's header and component rule nodes (the code rules; the AI steps
   were left out).
4. The **approved artwork** for the same product goes through the same steps.

Result: in **26 of 29** test products the generated artwork failed nothing that the approved artwork didn't also
fail. Some failed fewer rules than the approved file (2 vs 12, 8 vs 11, 2 vs 5). Three products differed. None of
their records had a leaflet, so one leaflet rule couldn't be met. One of them also had a 34 × 22 mm label that fails
the review's font-ratio check, and its approved label squeezes the text the same way.

The test also caught problems in the generator's own PDF. The extractor took Chrome's white page background for part
of the artwork and read the HTML header as a plain table. Since then the page has no background and the header is
drawn as stroked cell rectangles.

## 4. AI, but only with proof (20–21 Nov)

For injections the route and the reconstitution amounts exist only in the leaflet's prose. I chose to let AI read
them "so the margin of error is low", and asked for a second pass to verify. The check is code: every value needs a
word-for-word quote from the leaflet. Code rejects:
* a quote that is not in the leaflet;
* a diluent number that is not inside its quote;
* a route whose quote doesn't mention a vein or a muscle.

After that there is one targeted retry, then simpler code checks. If the leaflet doesn't state something, the box
gets a template line and the Zoho comment says so. In one test the leaflet named the route but no diluent. The value
was left as a placeholder instead of being invented.

A separate rule clash: injections were judged by both the liquid-injection and the dry-powder rules, which contradict
each other. Tracing the review code showed the cause was a misspelt dosage form in the records. The family is now
decided in code from the dosage form and the product name, not from a single free-text match.

## 5. From HTML to CorelDRAW (21–27 Nov)

* My own import test on 27 Nov showed that **CorelDRAW imports HTML as plain text**: only the insert came in, with
  broken accents.
* The PDF service (my extractor from the review repo, Docker on Zoho Catalyst) was changed to honour each page's CSS
  size instead of printing A4, and redeployed.
* The generator's font list was cut to Calibri and Arial, the only two the SOP allows, after I spotted stand-in fonts.
* A *Check PDF* gate in the workflow checks pages, sizes and file before upload.
* On 27 Nov delivery switched to PDF: WorkDrive upload and a Creator comment. Early December added the record's
  `AI_Creation_Url` field.

## 6. Every component (28 Nov – 2 Dec)

* **28 Nov:** tube (flat sheet, height = π × diameter, modelled on the approved artworks of 18 tube products, 14 of
  them with a tube page), sachet and inner sachet, ampoule and infusion labels, and the container drawing page.
* **1 Dec:** a batch of real requests exposed a **silent size bug**. Labels arrive as width × height with an empty
  length, but the code read length × width, so every label fell back to a default size. After the fix, six labels
  matched their approved sizes exactly.
* **2 Dec:** rules from the packaging managers.
  * Foil and label dimensions stay fixed on the page.
  * Text is never below 3 pt; if it can't fit, it overlaps and is flagged, rather than shrinking.
  * Multi-track foils split the width equally.
* An excipient audit of 19 requests against the formula and the SOP table found wrong or incomplete declarations on
  seven. Their three causes (English-only formulas, formula sub-tables not read, "Colorante" wording) were fixed in
  code. One colour name still lacks a Spanish entry.

## 7. Ten real requests, loops and cost (1–4 Dec)

* **Ten real requests, one audit (1 Dec):** the review's rule code was run on the generated artwork and on the
  approved artwork for ten real requests. It found **79** failed checks on ours against **271** on the approved
  files. Three caveats:
  * only the review's code rules ran; its AI steps were left out;
  * one rule couldn't be tested;
  * the review measures centring differently.
* **A loop:** the review workflow forwarded every request to creation (added 19 Nov), so every review re-created the
  artwork. A loop guard was added on 21 Nov, and the forward was removed on 2 Dec.
* **Cost-aware testing:** each live creation costs Catalyst compute. So regression tests replay saved requests through
  the current code locally and diff the HTML, instead of re-creating artwork live.
* **A quick review:** I also built a small code-only review workflow. The generated HTML, with the formula and
  leaflet text, is posted to it, so a basic rules report arrives soon after the artwork, with no AI cost. The full
  AI review stays for the final CorelDRAW artwork.

## 8. An empty answer that wasn't a bug (3 Dec)

The first English reference copy came back empty: 0 of 256 lines. The model was a reasoning model, and it had spent
all 12,000 output tokens on reasoning (`finish_reason: length`). The fix was batches of 70 text blocks and a
40,000-token cap. The same effect had appeared earlier in the leaflet extraction, where a 600-token cap gave a null
reply.

## Today (December 2026)

52 nodes; 7 builders covering 11 component types; about 358 KB of bundled layout code in production. In the 28
production (webhook) runs n8n kept (Dec 7–10), all succeeded, with a median of 55 s and the slowest at 117 s.
