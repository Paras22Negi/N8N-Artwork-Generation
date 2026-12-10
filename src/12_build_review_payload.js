// Build Artwork Review Payload (automated) — creates the SAME request body the Artwork Review workflow ("Artwork Webhook V2") receives
// from Zoho, plus ONE extra field: automated_run = true. Runs after the created artwork PDF has been uploaded to WorkDrive.
//
// Sources
//  - record / product / QQF / PIL / SLT / DRC fields ... the Artwork_Creation webhook body (it carries the same record data)
//  - art_pdf_download_url ................................ the PDF this workflow just uploaded (WorkDrive resource id)
//  - art_queries ......................................... Creator report All_Art_Queries (read by the previous node), expanded exactly the way
//                                                         the review payload carries them: one row per query per listed component
//                                                         { s_no: "<AQ_Reference>-<n>", Query, query_type, dosage_form, component, aq_reference }
// NOTE art_eng_pdf_download_url: this workflow creates the SPANISH artwork only. The review still downloads an English file
// ("Download English Artwork PDF"; not used by the checks today), so the Spanish PDF link is sent in that field until an English artwork exists.
const body = $('Webhook').first().json.body || {};
const up = $('Upload PDF to WorkDrive').first().json || {};
const first = (Array.isArray(up.data) ? up.data[0] : up.data) || {};
const att = first.attributes || {};
const resourceId = String(att.resource_id || first.id || att.id || '').trim();
if (!resourceId) throw new Error('WorkDrive upload returned no resource id: ' + JSON.stringify(up).slice(0, 300));
const artUrl = 'https://download.zoho.com/v1/workdrive/download/' + resourceId;

// ── art_queries (same expansion as the Zoho payload) ────────────────────────────────────────────────
const qr = $input.first().json || {};
const masters = Array.isArray(qr.data) ? qr.data : [];
if (!masters.length) throw new Error('All_Art_Queries returned no rows: ' + JSON.stringify(qr).slice(0, 300));
const art_queries = [];
for (const m of masters) {
  for (const q of (m.Queries || [])) {
    const mm = String(q.display_value || '').match(/^\s*(\d+)\s*\|\s*(.*?)\s*\|\s*([\s\S]*)$/);
    if (!mm) continue;
    const comps = mm[2].split(',').map((x) => x.trim()).filter(Boolean);
    for (const c of comps) {
      art_queries.push({
        s_no: String(m.AQ_Reference) + '-' + mm[1],
        Query: mm[3].trim(),
        query_type: m.Query_Type || '',
        dosage_form: m.Dosage_Form || '',
        component: c,
        aq_reference: String(m.AQ_Reference),
      });
    }
  }
}
if (!art_queries.length) throw new Error('No art_queries could be built from All_Art_Queries');

// ── the review payload: exactly the fields the review receives (creation-only fields are not copied) ──
const KEYS = [
  'record_id', 'art_folder_id', 'ac_reference', 'country', 'product_code', 'd_code', 'generic_name', 'generic', 'presentation', 'crm_country',
  'spanish', 'pack_type', 'composition1', 'dosage_form', 'packing', 'composition', 'shelf_life_months', 'slt_download_url', 'slt_doca_ref',
  'slt_version', 'writer_doc_id', 'writer_download_url_pdf', 'writer_download_url_html', 'writer_publish_url', 'product_name',
  'generic_product_code', 'generic_shelf_life_months', 'gpmi_record_id', 'qqf_record_id', 'qqf_data_available', 'qqf_file_id', 'qqf_download_url',
  'pil_record_id', 'pil_data_available', 'pil_file_id', 'pil_download_url', 'pil_spanish_data_available', 'pil_spanish_file_id',
  'pil_spanish_download_url', 'source_product_crm_id', 'drc_lookup_completed', 'drc_records_found', 'registration_records_found',
  'drc_registrations', 'additional_data', 'gpmi_generic_name', 'product_use_type', 'drc_trade_code_lookup_completed', 'drc_trade_drc_count',
  'drc_trade_product_count', 'drc_trade_code_data',
];
const payload = {};
for (const k of KEYS) payload[k] = body[k] !== undefined ? body[k] : '';
payload.art_eng_pdf_download_url = artUrl; // placeholder: Spanish-only for now (see note above)
payload.art_pdf_download_url = artUrl;
payload.stacking = Array.isArray(body.stacking) ? body.stacking : (body.stacking ? [String(body.stacking)] : []);
payload.ac_reference = /^\d+$/.test(String(body.ac_reference)) ? Number(body.ac_reference) : payload.ac_reference; // the review receives it as a number
payload.art_queries = art_queries;
payload.automated_run = true; // the ONE extra field: shown at the top of the review report

return [{ json: payload }];
