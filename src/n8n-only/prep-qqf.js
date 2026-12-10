// n8n Code node: "Prep QQF"
const b = $('Webhook').first().json.body || {};
const ad = b.additional_data || {};
return [{ json: { qqf_url: (ad.qqf_spanish_data_available ? ad.qqf_spanish_download_url : b.qqf_download_url) || '' } }];