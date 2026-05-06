import { data as json } from "react-router";
import { authenticate } from "../shopify.server";

export async function action({ request }) {
  const { admin } = await authenticate.public.appProxy(request);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { productId, rating, author, body: reviewBody } = body;

  if (!productId || !rating || !author || !reviewBody) {
    return json({ error: "Missing required fields." }, { status: 422 });
  }

  // 1. Fetch existing metafield
  const existing = await getMetafield(admin, productId);
  const store = existing ?? { reviews: [], summary: { total: 0, average: 0 } };

  // 2. Add new review
  const newReview = {
    id: crypto.randomUUID(),
    rating: Number(rating),
    author: author.trim(),
    body: reviewBody.trim(),
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  store.reviews.unshift(newReview);
  store.summary = buildSummary(store.reviews.filter(r => r.status === "approved"));

  // 3. Save back to metafield
  await upsertMetafield(admin, productId, store);

  return json({ success: true });
}

// ── Helpers ──────────────────────────────────────────────────────

async function getMetafield(admin, productId) {
  const res = await admin.graphql(`
    query {
      product(id: "gid://shopify/Product/${productId}") {
        metafield(namespace: "reviews", key: "data") {
          value
        }
      }
    }
  `);
  const data = await res.json();
  const raw = data?.data?.product?.metafield?.value;
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function upsertMetafield(admin, productId, store) {
  await admin.graphql(`
    mutation {
      metafieldsSet(metafields: [{
        ownerId: "gid://shopify/Product/${productId}",
        namespace: "reviews",
        key: "data",
        type: "json",
        value: ${JSON.stringify(JSON.stringify(store))}
      }]) {
        userErrors { field message }
      }
    }
  `);
}

export function buildSummary(approvedReviews) {
  const total = approvedReviews.length;
  const average = total
    ? Math.round((approvedReviews.reduce((s, r) => s + r.rating, 0) / total) * 10) / 10
    : 0;
  return { total, average };
}