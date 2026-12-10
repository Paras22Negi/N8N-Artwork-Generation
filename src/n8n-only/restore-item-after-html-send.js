// n8n Code node: "Restore Item After HTML Send"
// the HTML hop must not change what the PDF step receives: hand the original 'Name Artwork File' item on
return [{ json: $('Name Artwork File').first().json }];