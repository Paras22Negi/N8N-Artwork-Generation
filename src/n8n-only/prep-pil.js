// n8n Code node: "Prep PIL"
const b = $('Webhook').first().json.body || {};
const es = !!b.pil_spanish_data_available;
return [{ json: { pil_url: (es ? b.pil_spanish_download_url : b.pil_download_url) || '', pil_language: es ? 'es' : 'en' } }];