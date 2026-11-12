-- The milestone 1 deck: ~25 generic activities, no venues or locations (spec A1).
-- Lives in a migration, not seed.sql, so hosted databases get it too.
-- To change the catalogue later, add a migration; retire rows with active = false.
insert into public.activities (position, slug, title, category, emoji, blurb) values
  ( 1, 'bowling',          'Bowling',              'active',        '🎳', 'Gutter balls, silly shoes, loser buys the fries.'),
  ( 2, 'new-restaurant',   'Try a new restaurant', 'food-drink',    '🍜', 'Somewhere neither of you has been. Order something you can''t pronounce.'),
  ( 3, 'movie-night-out',  'Movie at the cinema',  'entertainment', '🍿', 'Big screen, big popcorn, whispered commentary.'),
  ( 4, 'picnic',           'Picnic in the park',   'outdoors',      '🧺', 'Snacks, a blanket and absolutely no agenda.'),
  ( 5, 'arcade',           'Arcade',               'entertainment', '🕹️', 'Air hockey grudge match, then pool your tickets for a terrible prize.'),
  ( 6, 'coffee-walk',      'Coffee and a walk',    'chill',         '☕', 'Grab something warm and wander with no destination.'),
  ( 7, 'museum',           'Museum or gallery',    'culture',       '🖼️', 'Pick a favourite piece each and defend it.'),
  ( 8, 'cocktail-bar',     'Cocktail bar',         'food-drink',    '🍸', 'Order for each other and see who knows who better.'),
  ( 9, 'climbing',         'Indoor climbing',      'active',        '🧗', 'Bouldering for beginners. Chalk hands, big grins.'),
  (10, 'live-music',       'Live music',           'entertainment', '🎸', 'A small gig, a local band, or whatever''s on tonight.'),
  (11, 'hike',             'Go for a hike',        'outdoors',      '🥾', 'A trail, a view at the top and snacks you''ve earned.'),
  (12, 'board-game-cafe',  'Board game cafe',      'chill',         '🎲', 'Hundreds of games, one winner, lots of trash talk.'),
  (13, 'street-food',      'Street food crawl',    'food-drink',    '🌮', 'Share a bit of everything from as many stalls as you can.'),
  (14, 'mini-golf',        'Mini golf',            'active',        '⛳', 'Windmills, loop-the-loops and suspiciously creative scoring.'),
  (15, 'comedy-show',      'Comedy show',          'entertainment', '🎤', 'Stand-up or improv. Sit in the front row if you dare.'),
  (16, 'farmers-market',   'Market wander',        'outdoors',      '🛍️', 'Browse stalls, taste samples, go home with something odd.'),
  (17, 'cooking-together', 'Cook something new',   'food-drink',    '🍳', 'Pick a recipe neither of you has made and cook it together.'),
  (18, 'escape-room',      'Escape room',          'entertainment', '🔐', 'Sixty minutes, one locked room, find out who stays calm.'),
  (19, 'theatre',          'Theatre or a show',    'culture',       '🎭', 'A play, a musical or something experimental and confusing.'),
  (20, 'cycling',          'Bike ride',            'active',        '🚲', 'Rent bikes and ride somewhere you''d never walk to.'),
  (21, 'dessert-run',      'Dessert run',          'food-drink',    '🍦', 'Skip dinner, go straight to the good part.'),
  (22, 'stargazing',       'Stargazing',           'outdoors',      '🌌', 'Find somewhere dark, look up and make up constellations.'),
  (23, 'spa-day',          'Spa or massage',       'chill',         '💆', 'Do absolutely nothing, but professionally.'),
  (24, 'karaoke',          'Karaoke',              'entertainment',        '🎶', 'Private room, questionable song choices, no judgement.'),
  (25, 'workshop',         'Try a class',          'culture',       '🏺', 'Pottery, painting, dance: learn something badly together.');
