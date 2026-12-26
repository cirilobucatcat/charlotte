# Charlotte

A concept pâtisserie: a storefront anyone can try, and the private admin its Admins use to run it.

## Catalogue

**Product**:
Anything the shop sells: a cake, a box of petits gâteaux, and later cupcakes or other sweets.
_Avoid_: cake (as the general term), item, treat, sweet

**Category**:
A group of Products shown together, such as Signature cakes or Petits gâteaux. Every Product belongs to exactly one. It has a name and an optional short name for the shop's filter, and Admins set the order Categories (and the Products in each) appear in. It can be hidden, and deleted only when empty.
_Avoid_: type, range, collection

**Tag**:
A mark for an occasion or dietary need (Birthdays, Weddings, Eggless, Gift boxes). A Product can have several. The list of Tags is fixed.
_Avoid_: label, filter

**Size**:
A way to buy a Product at its own price, with a detail line saying how much it is (6″ · Serves 6–8, Box of six).
_Avoid_: variant, SKU

**Choice group**:
A named set of Options on a Product (Sponge, Frosting). The customer picks exactly one, and it never changes the price.
_Avoid_: option set, modifier, add-on

**Option**:
One entry in a Choice group (Dark chocolate). Each Choice group has one default Option.
_Avoid_: variant, choice

**Notes**:
A Product's short line of three ingredients joined by middle dots ("Vanilla chiffon · strawberry · chantilly").
_Avoid_: subtitle, tagline

**Badge**:
A two- or three-word marker on a Product's arch ("Signature", "Eggless option"). A Product has at most one.

**Photo**:
A picture of a Product, up to four. The first is the main image shown on its card, page and in the Bag; a Product without photos shows its built-in artwork. Its alt text is the Product's name unless the Admin writes another.
_Avoid_: image, picture

**Tint**:
The colour behind a Product's arch, one of strawberry, chocolate, lemon or pistachio.
_Avoid_: background, colour

**Sample price**:
A price that came with the starting Products and hasn't yet been confirmed as real.

## Charlotte's admin

**Charlotte's admin**:
The private area only Admins can open, made up of the Overview, Orders and Inventory. Say the full name for the area; "Admin" alone is a person.
_Avoid_: admin panel, dashboard, back office

**Overview**:
The first screen of Charlotte's admin: recent Orders, sales totals and Products that need attention.
_Avoid_: dashboard, home

**Inventory**:
The part of Charlotte's admin where Admins manage Products and Categories. It manages what is offered, not how many are left.
_Avoid_: stock, catalogue manager

**Admin**:
A person approved to sign in to Charlotte's admin. Every Admin can do everything.
_Avoid_: staff, user, owner

**Status**:
Whether customers can see and buy a Product: Available, Sold out or Hidden.
_Avoid_: state, visibility

**Available**:
The Status of a Product customers can see and add to their Bag.

**Sold out**:
The Status of a Product customers can see but not add to their Bag.
_Avoid_: out of stock, unavailable

**Hidden**:
The Status of a Product customers cannot see at all. New Products start Hidden, and a Product that is no longer sold is Hidden rather than deleted. A Category can also be hidden, which hides all its Products.
_Avoid_: deleted, archived, draft

## Bag

**Bag**:
The Products a customer intends to buy, kept on their own device until checkout.
_Avoid_: cart, basket

**Bag line**:
One Product in the Bag with its Size, Options, Message and quantity. The date and Time window belong to the whole Bag, not to a line.
_Avoid_: cart item, line item

**Unavailable Bag line**:
A Bag line whose Product is now Sold out or Hidden, or whose Size or Option no longer exists. It can only be removed.
_Avoid_: expired line, invalid line

**Message**:
The personal message a customer asks for on a Product, offered only on Products that allow one.
_Avoid_: inscription, note

## Orders

**Sample Order**:
A made-up Order that comes with the shop, so the Overview is never empty. Nothing was paid, and it is never deleted.
_Avoid_: fake order, demo order

**Customer**:
A person buying from the shop. Customers have no account; an Order holds their contact details.
_Avoid_: client, guest, user

**Order**:
What a Customer bought and paid for in one checkout, with one Fulfilment, one date and one Time window. It keeps the names, Options and prices as they were when it was paid, whatever happens to the Products later.
_Avoid_: purchase, transaction, sale

**Order line**:
One Product in an Order with its Size, Options, Message, quantity and the price paid. Unlike a Bag line, it never changes.
_Avoid_: line item, order item

**Fulfilment**:
How a Customer receives an Order: Collection or Delivery.
_Avoid_: shipping, pickup

**Time window**:
The two-hour period on the Order's date when it is collected or delivered.
_Avoid_: slot, appointment

**Order stage**:
How far along an Order is: New, Preparing, Ready, Completed or Cancelled. Not to be confused with a Product's Status.
_Avoid_: order status, state

**New**:
The Order stage of an Order that is paid and not yet started. An unpaid checkout is not an Order.
_Avoid_: pending, open

**Preparing**:
The Order stage of an Order the kitchen is working on.

**Ready**:
The Order stage of an Order waiting to be collected or delivered.

**Completed**:
The Order stage of an Order the Customer has received. It can no longer be Cancelled.
_Avoid_: closed, done, fulfilled

**Cancelled**:
The Order stage of an Order that was stopped and its payment refunded.
_Avoid_: deleted, void
