-- Made-up ingredient lists for the four starting Products. A separate migration because hosted
-- databases already have the starting data, and only rows still empty are written, so an Admin's
-- own list is never overwritten. The e2e helper replays this after the starting data.

update products set ingredients = 'Imagined recipe: vanilla chiffon, fresh strawberries, chantilly cream, vanilla bean and a touch of gold leaf.'
  where slug = 'strawberry-charlotte' and ingredients = '';

update products set ingredients = 'Imagined recipe: dark cocoa sponge, chocolate ganache, morello cherries and flecks of gold leaf.'
  where slug = 'midnight-chocolate' and ingredients = '';

update products set ingredients = 'Imagined recipe: lemon chiffon, lemon curd, lavender buttercream and candied lemon.'
  where slug = 'lemon-lavender' and ingredients = '';

update products set ingredients = 'Imagined recipe: pistachio sponge, pistachio and rosewater buttercream, and sugared rosebuds.'
  where slug = 'rose-pistachio-petits' and ingredients = '';
