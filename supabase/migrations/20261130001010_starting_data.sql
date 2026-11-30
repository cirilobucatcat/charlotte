-- Starting data: the two Categories and four Products the storefront launched with.
-- All prices are Sample prices (cents). The e2e helper replays this file to reset the
-- database, so it must stay a plain list of INSERTs into empty tables.

insert into categories (name, short_name, position, hidden) values
  ('Signature cakes', 'Cakes', 0, false),
  ('Petits gâteaux', 'Petits', 1, false);

insert into products (slug, name, category_id, notes, description, ingredients, badge, tags, tint, status, allows_message, position)
select v.slug, v.name, c.id, v.notes, v.description, '', v.badge, v.tags, v.tint, 'available', v.allows_message, v.position
from (values
  ('strawberry-charlotte', 'Strawberry Charlotte', 'Signature cakes',
   'Vanilla chiffon · strawberry · chantilly',
   'Our namesake. Layers of airy vanilla chiffon with fresh strawberries and whipped chantilly, softly tinted and finished by hand with piped rosettes and a touch of gold leaf.',
   'Signature', array['birthdays','weddings'], 'strawberry', true, 0),
  ('midnight-chocolate', 'Midnight Chocolate', 'Signature cakes',
   'Dark cocoa · ganache · cherry',
   'For the chocolate devoted. Deep, dark cocoa sponge layered with silky ganache and morello cherries, finished with a glossy ganache drip, fresh cherries and flecks of gold leaf.',
   null, array['birthdays'], 'chocolate', true, 1),
  ('lemon-lavender', 'Lemon Lavender', 'Signature cakes',
   'Lemon curd · lavender · chiffon',
   'Bright and gently floral. Lemon chiffon filled with sharp lemon curd and a whisper of lavender buttercream, crowned with candied lemon and a single sprig of lavender. Also made eggless.',
   'Eggless option', array['eggless','weddings'], 'lemon', true, 2),
  ('rose-pistachio-petits', 'Rose Pistachio Petits', 'Petits gâteaux',
   'Box of six · rosewater · pistachio',
   'Six petite cakes in fluted cases. Pistachio sponge piped high with pistachio and rosewater buttercream, each one finished with a sugared rosebud. Boxed for gifting, or for keeping.',
   null, array['gift-boxes'], 'pistachio', false, 0)
) as v(slug, name, category, notes, description, badge, tags, tint, allows_message, position)
join categories c on c.name = v.category;

-- Sizes: the 8″ and 10″ prices are the 6″ price + $16 / + $38.
insert into sizes (product_id, label, detail, price_cents, position, is_sample_price)
select p.id, v.label, v.detail, v.price_cents, v.position, true
from (values
  ('strawberry-charlotte', '6″', 'Serves 6–8', 4800, 0),
  ('strawberry-charlotte', '8″', 'Serves 10–12', 6400, 1),
  ('strawberry-charlotte', '10″', 'Serves 16–20', 8600, 2),
  ('midnight-chocolate', '6″', 'Serves 6–8', 5200, 0),
  ('midnight-chocolate', '8″', 'Serves 10–12', 6800, 1),
  ('midnight-chocolate', '10″', 'Serves 16–20', 9000, 2),
  ('lemon-lavender', '6″', 'Serves 6–8', 4600, 0),
  ('lemon-lavender', '8″', 'Serves 10–12', 6200, 1),
  ('lemon-lavender', '10″', 'Serves 16–20', 8400, 2),
  ('rose-pistachio-petits', 'Box of six', 'Six petits gâteaux', 2800, 0)
) as v(slug, label, detail, price_cents, position)
join products p on p.slug = v.slug;

-- The three cakes choose a Sponge.
insert into choice_groups (product_id, name, position)
select id, 'Sponge', 0 from products where slug in ('strawberry-charlotte', 'midnight-chocolate', 'lemon-lavender');

insert into options (choice_group_id, name, position, is_default)
select g.id, v.name, v.position,
  -- Midnight Chocolate defaults to Dark chocolate; the others to the first Option.
  case when p.slug = 'midnight-chocolate' then v.name = 'Dark chocolate' else v.position = 0 end
from choice_groups g
join products p on p.id = g.product_id
cross join (values
  ('Vanilla chiffon', 0),
  ('Dark chocolate', 1),
  ('Eggless vanilla', 2)
) as v(name, position)
where g.name = 'Sponge';
