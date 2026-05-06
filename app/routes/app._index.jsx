import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const host = url.searchParams.get("host");
  return { shop: session.shop, host };
};

export default function Index() {
  const { shop, host } = useLoaderData();

  return (
    <s-page heading="Product Reviews">
      <s-section heading="Manage your store reviews">
        <s-paragraph>
          View, approve, and reject customer reviews submitted from your storefront.
          All reviews are saved directly to product metafields.
        </s-paragraph>
        <s-stack direction="inline" gap="base">
          
            <a href={`https://admin.shopify.com/store/${shop.replace('.myshopify.com', '')}/apps/e82d68e86bd2550fe8a97306c0465445/app/reviews`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-block',
              padding: '0.75rem 1.75rem',
              background: '#111827',
              color: '#fff',
              borderRadius: 8,
              fontSize: '1rem',
              fontWeight: 600,
              textDecoration: 'none',
              marginTop: '0.5rem'
            }}
          >
            Open Reviews Dashboard →
          </a>
        </s-stack>
      </s-section>

      <s-section slot="aside" heading="How it works">
        <s-unordered-list>
          <s-list-item>Customer submits a review on the product page</s-list-item>
          <s-list-item>Review is saved to the product metafield as pending</s-list-item>
          <s-list-item>You approve or reject it from the dashboard</s-list-item>
          <s-list-item>Approved reviews appear on the storefront</s-list-item>
        </s-unordered-list>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};