import { data as json, useLoaderData, useFetcher } from "react-router";
import { authenticate } from "../shopify.server";
import { useState } from "react";

export function handle() {
  return { embedded: false };
}

export async function loader({ request }) {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");
  const host = url.searchParams.get("host");

  const { admin } = await authenticate.admin(request, { shop, host });

  const res = await admin.graphql(`
    query {
      products(first: 50) {
        edges {
          node {
            id
            title
            metafield(namespace: "reviews", key: "data") {
              value
            }
          }
        }
      }
    }
  `);

  const data = await res.json();
  const products = data.data.products.edges
    .map(({ node }) => {
      if (!node.metafield) return null;
      let store;
      try { store = JSON.parse(node.metafield.value); } catch { return null; }
      return {
        id: node.id.split("/").pop(),
        title: node.title,
        reviews: store.reviews || [],
      };
    })
    .filter(Boolean);

  return { products };
}

export async function action({ request }) {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");
  const host = url.searchParams.get("host");

  const { admin } = await authenticate.admin(request, { shop, host });
  const formData = await request.formData();
  const intent    = formData.get("intent");
  const productId = formData.get("productId");
  const reviewId  = formData.get("reviewId");

  if (intent === "refresh") {
    return json({ success: true });
  }

  const res = await admin.graphql(`
    query {
      product(id: "gid://shopify/Product/${productId}") {
        metafield(namespace: "reviews", key: "data") { value }
      }
    }
  `);
  const data = await res.json();
  const store = JSON.parse(data.data.product.metafield.value);

  if (intent === "delete") {
    store.reviews = store.reviews.filter(r => r.id !== reviewId);
  } else {
    const review = store.reviews.find(r => r.id === reviewId);
    if (review) review.status = intent === "approve" ? "approved" : "rejected";
  }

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

  return json({ success: true });
}

export default function ReviewsAdmin() {
  const { products } = useLoaderData();
  const fetcher = useFetcher();
  const [tab, setTab] = useState("pending");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const allReviews = products.flatMap(p =>
    p.reviews.map(r => ({ ...r, productTitle: p.title, productId: p.id }))
  );

  const filtered = allReviews.filter(r => r.status === tab);

  function doAction(intent, productId, reviewId) {
    fetcher.submit(
      { intent, productId, reviewId },
      { method: "post" }
    );
  }

  function handleRefresh() {
    setIsRefreshing(true);
    window.location.reload();
  }

  return (
    <div style={styles.page}>
      <div style={styles.headerRow}>
        <h1 style={styles.heading}>Product Reviews</h1>
        <button
          onClick={handleRefresh}
          style={styles.refreshBtn}
          disabled={isRefreshing}
        >
          {isRefreshing ? "Refreshing…" : "🔄 Refresh"}
        </button>
      </div>

      <div style={styles.tabs}>
        {["pending", "approved", "rejected"].map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)} ({allReviews.filter(r => r.status === t).length})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p style={styles.empty}>No {tab} reviews.</p>
      ) : (
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Product</th>
              <th style={styles.th}>Author</th>
              <th style={styles.th}>Rating</th>
              <th style={styles.th}>Review</th>
              <th style={styles.th}>Date</th>
              <th style={styles.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(r => (
              <tr key={r.id} style={styles.tr}>
                <td style={styles.td}>{r.productTitle}</td>
                <td style={styles.td}>{r.author}</td>
                <td style={styles.td}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</td>
                <td style={styles.td}>{r.body.slice(0, 80)}{r.body.length > 80 ? "…" : ""}</td>
                <td style={styles.td}>{new Date(r.createdAt).toLocaleDateString()}</td>
                <td style={styles.td}>
                  <div style={styles.actions}>
                    {tab !== "approved" && (
                      <button style={styles.btnGreen} onClick={() => doAction("approve", r.productId, r.id)}>Approve</button>
                    )}
                    {tab !== "rejected" && (
                      <button style={styles.btnRed} onClick={() => doAction("reject", r.productId, r.id)}>Reject</button>
                    )}
                    <button style={styles.btnGray} onClick={() => doAction("delete", r.productId, r.id)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const styles = {
  page:       { fontFamily: "sans-serif", padding: "2rem", maxWidth: 1100, margin: "0 auto" },
  headerRow:  { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" },
  heading:    { fontSize: "1.75rem", fontWeight: 700, margin: 0 },
  refreshBtn: { padding: "0.5rem 1.25rem", background: "#f3f4f6", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer", fontSize: "0.95rem", fontWeight: 500 },
  tabs:       { display: "flex", gap: "0.5rem", marginBottom: "1.5rem" },
  tab:        { padding: "0.5rem 1.25rem", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: "0.95rem" },
  tabActive:  { background: "#111827", color: "#fff", border: "1px solid #111827" },
  table:      { width: "100%", borderCollapse: "collapse" },
  th:         { textAlign: "left", padding: "0.75rem 1rem", background: "#f9fafb", borderBottom: "2px solid #e5e7eb", fontSize: "0.875rem", fontWeight: 600 },
  tr:         { borderBottom: "1px solid #e5e7eb" },
  td:         { padding: "0.75rem 1rem", fontSize: "0.9rem", verticalAlign: "top" },
  actions:    { display: "flex", gap: "0.4rem" },
  btnGreen:   { padding: "0.35rem 0.75rem", background: "#059669", color: "#fff", border: "none", borderRadius: 5, cursor: "pointer", fontSize: "0.8rem" },
  btnRed:     { padding: "0.35rem 0.75rem", background: "#dc2626", color: "#fff", border: "none", borderRadius: 5, cursor: "pointer", fontSize: "0.8rem" },
  btnGray:    { padding: "0.35rem 0.75rem", background: "#6b7280", color: "#fff", border: "none", borderRadius: 5, cursor: "pointer", fontSize: "0.8rem" },
  empty:      { color: "#9ca3af", textAlign: "center", padding: "3rem 0" },
};