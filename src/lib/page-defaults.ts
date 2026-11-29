/**
 * Store page definitions and their drafted default bodies (FR-ADM-2,
 * final slice). The Super Admin edits these in /admin/pages; the
 * defaults below are drafts for the owner to review and approve
 * before launch (PRD section 9, open decision 2). Bodies are plain
 * text: blank lines separate paragraphs and lines starting with
 * "## " render as subheadings.
 */
export interface PageDefinition {
  slug: string;
  title: string;
  defaultBody: string;
}

export const PAGE_DEFINITIONS: PageDefinition[] = [
  {
    slug: "shipping",
    title: "Shipping and Delivery",
    defaultBody: `GADE delivers across Pakistan. Orders are dispatched from our studio after confirmation, and delivery charges are calculated at checkout based on your city and shown before you place the order.

## Delivery time
Most orders arrive within 2 to 5 working days. Remote areas can take a little longer. You will see the courier name and tracking number on your order page as soon as your order ships.

## Payment on delivery
Pay the courier in cash when your order arrives. Please keep the exact amount ready where possible.

## Questions about a delivery
Track your order any time from your account page. If a delivery is delayed or arrives damaged, contact us on WhatsApp or by email and we will sort it out.`,
  },
  {
    slug: "returns",
    title: "Returns and Exchanges",
    defaultBody: `If something is not right, you can request a return or an exchange within 7 days of delivery, provided the item is unused, unwashed and in its original condition with tags attached.

## How to request a return
Open your order from your account page and choose Request a return or exchange. Tell us which items are coming back and why, and our team will review the request and confirm the next steps.

## Refunds
Approved refunds for cash on delivery orders are sent back to you manually by our team, and we will share the reference with you. Approved items are restocked once they reach us and pass a quality check.

## Exchanges
For a size or colour exchange, mention the replacement you want in your return request. If the replacement costs more, the difference is payable on delivery.`,
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    defaultBody: `GADE collects only the information needed to run the store and deliver your orders.

## What we collect
Your name, email, mobile number and delivery address when you create an account or place an order, plus the details of what you bought. We do not collect or store card numbers; cash on delivery is our launch payment method.

## How we use it
To process and deliver orders, to contact you about your order, to prevent fraud, and, with your permission, to tell you about new products. We share your name, address and phone number with the courier delivering your order, and nothing more.

## Your rights
You can see and update your details from your account page at any time. To ask for your data to be deleted, email us and we will action it, keeping only the order records the law requires us to retain.`,
  },
  {
    slug: "terms",
    title: "Terms of Service",
    defaultBody: `By using the GADE store you agree to these terms.

## Orders and pricing
All prices are in Pakistani Rupees and include any applicable taxes. An order is confirmed once our team confirms it with you. If a price or product detail is shown incorrectly by mistake, we may cancel the affected order and refund any amount paid.

## Payment
Cash on delivery is payable to the courier when your order arrives. Please inspect your package on delivery where the courier allows it.

## Products
We work hard to show colours and fits accurately. Screens vary, so a shade may look slightly different in person. Size guidance on each product page is there to help you choose.

## Liability
Nothing in these terms limits your rights under Pakistani consumer law. Our liability for any order is limited to the amount paid for that order.`,
  },
  {
    slug: "faq",
    title: "Frequently Asked Questions",
    defaultBody: `## How do I place an order?
Browse the shop, choose your size and colour, add items to your bag and check out. You will sign in or create an account at checkout so we can keep your order safe and trackable.

## How do I pay?
Cash on delivery at launch. Pay the courier when your order arrives.

## What are the delivery charges?
Delivery is calculated at checkout from your city and shown before you confirm. Orders above the free delivery threshold ship free; the threshold is shown in the shop.

## How do I track my order?
Sign in and open your account. Every order shows its live status, and the courier and tracking number appear once it ships.

## Can I change or cancel an order?
You can cancel from your account while the order is still Pending or Confirmed. After it is packed, contact us on WhatsApp and we will try to help.

## What if my item does not fit?
Request an exchange within 7 days of delivery from your order page. See the Returns and Exchanges page for the full policy.`,
  },
  {
    slug: "contact",
    title: "Contact Us",
    defaultBody: `We reply fastest on WhatsApp during working hours, Monday to Saturday. You can also reach us by email or through our social pages below.

For order questions, include your order number (it looks like GADE-000123) so we can find your order quickly.`,
  },
];

export function pageDefinition(slug: string): PageDefinition | null {
  return PAGE_DEFINITIONS.find((page) => page.slug === slug) ?? null;
}
