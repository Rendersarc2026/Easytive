// Fixed messages for changes the store API turns down, by error code and by field.

export const problems: Record<string, string> = {
  sku_taken: "One of those SKUs is already used, perhaps by a deleted pack. Use a different one.",
  not_enough_stock: "There isn't that much in stock to remove.",
  not_found: "That's no longer there. Someone may have deleted it.",
  "upload-empty": "That file was empty. Pick the image again.",
  "upload-size": "That image is over 4 MB. Export it smaller and try again.",
  "upload-type": "Only JPEG, PNG, WebP or AVIF images can be uploaded.",
  "upload-store": "The image couldn't be stored. Try again in a moment.",
  unknown: "That didn't save. Check the form and try again.",
};

export const fieldProblems: Record<string, string> = {
  hsnCode: "The HSN code must have 4, 6 or 8 digits.",
  fssaiLicence: "The FSSAI licence number must have 14 digits.",
  gstPercent: "GST must be between 0 and 100.",
  variants: "Each pack needs its own SKU.",
  "variants.sku": "SKUs can use capital letters, digits and dashes only.",
  "variants.pricePaise": "Each price must be between Rs. 0.01 and Rs. 1,00,000, and not above the MRP.",
  "variants.mrpPaise": "Each MRP must be between Rs. 0.01 and Rs. 1,00,000.",
  ingredients: "An ingredient name or amount is too long, or there are more than 40.",
  "ingredients.name": "One of the ingredient names is too long.",
  "ingredients.dose": "One of the ingredient amounts is too long.",
  faqs: "There can be up to 20 questions.",
  "faqs.question": "One of the questions is over 200 characters.",
  "faqs.answer": "One of the answers is over 2,000 characters.",
};
