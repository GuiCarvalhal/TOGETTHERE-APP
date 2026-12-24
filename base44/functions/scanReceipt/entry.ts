import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// Reads a photo of a receipt and returns the fields the expense form needs, so
// the person who paid only has to confirm them. The image is the one the app
// already uploaded as the expense's receipt (public storage URL), so nothing is
// stored twice: the same photo stays attached to the expense.
const CATEGORIES = ['food', 'lodging', 'transport', 'activities', 'other'];

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Merchant or place name as printed on the receipt, without address or phone.' },
    amount: { type: 'number', description: 'The final total the customer actually paid, including tax, service and tip. Never a subtotal.' },
    currency: { type: 'string', description: 'ISO 4217 three-letter currency code inferred from the symbols, words and locale on the receipt.' },
    date: { type: 'string', description: 'Date printed on the receipt as YYYY-MM-DD, or an empty string when no date is readable.' },
    category: { type: 'string', enum: CATEGORIES, description: 'Best fit for the kind of spending on this receipt.' },
  },
  required: ['title', 'amount', 'currency', 'date', 'category'],
};

const PROMPT = [
  'You are reading a photograph of a payment receipt for a shared travel expense.',
  'Extract exactly these fields:',
  '- title: the merchant or venue name as printed (restaurant, hotel, shop, taxi company). No address, no phone number, no receipt number. Keep it short and human.',
  '- amount: the FINAL total actually charged to the customer (grand total, including taxes, service charge and tip). If several totals are printed, take the largest amount actually paid, never a subtotal, never a single line item.',
  '- currency: the ISO 4217 three-letter code that matches the currency on the receipt. Infer it from the symbol or wording (R$ -> BRL, € -> EUR, $ with a US address -> USD, £ -> GBP, and so on). If the receipt is ambiguous between currencies that share a symbol, use the country on the receipt.',
  '- date: the date on the receipt as YYYY-MM-DD. If no date is readable, return an empty string.',
  '- category: one of food, lodging, transport, activities, other, whichever best describes the spending.',
  'Never invent a value you cannot see. If the photo is not a receipt at all, return an empty title and amount 0.',
].join('\n');

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { receipt_url } = await req.json().catch(() => ({}));
    if (typeof receipt_url !== 'string' || !/^https:\/\//i.test(receipt_url) || receipt_url.length > 2000) {
      return Response.json({ error: 'receipt_url is required' }, { status: 400 });
    }

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: PROMPT,
      file_urls: [receipt_url],
      response_json_schema: SCHEMA,
    });
    const raw = result && typeof result === 'object' ? result : {};

    // Normalize before it reaches the form: a bad number or a made-up currency
    // must never prefill a field the person then saves without noticing.
    const amount = Number(raw.amount);
    const currency = String(raw.currency || '').trim().toUpperCase();
    const date = String(raw.date || '').trim();
    const category = String(raw.category || '').trim().toLowerCase();

    return Response.json({
      draft: {
        title: String(raw.title || '').trim().slice(0, 80),
        amount: Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null,
        currency: /^[A-Z]{3}$/.test(currency) ? currency : null,
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
        category: CATEGORIES.includes(category) ? category : null,
      },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}