// Test data only: a copy of the 25 seeded activities. Never import from app code.
export type FixtureActivity = {
  id: string;
  slug: string;
  title: string;
  category: string;
  blurb: string;
  position: number;
  active: boolean;
};

export const CATALOGUE: readonly FixtureActivity[] = [
  { id: "id-bowling", slug: "bowling", title: "Bowling", category: "active", blurb: "Gutter balls, silly shoes, loser buys the fries.", position: 1, active: true },
  { id: "id-new-restaurant", slug: "new-restaurant", title: "Try a new restaurant", category: "food-drink", blurb: "Somewhere neither of you has been. Order something you can't pronounce.", position: 2, active: true },
  { id: "id-movie-night-out", slug: "movie-night-out", title: "Movie at the cinema", category: "entertainment", blurb: "Big screen, big popcorn, whispered commentary.", position: 3, active: true },
  { id: "id-picnic", slug: "picnic", title: "Picnic in the park", category: "outdoors", blurb: "Snacks, a blanket and absolutely no agenda.", position: 4, active: true },
  { id: "id-arcade", slug: "arcade", title: "Arcade", category: "entertainment", blurb: "Air hockey grudge match, then pool your tickets for a terrible prize.", position: 5, active: true },
  { id: "id-coffee-walk", slug: "coffee-walk", title: "Coffee and a walk", category: "chill", blurb: "Grab something warm and wander with no destination.", position: 6, active: true },
  { id: "id-museum", slug: "museum", title: "Museum or gallery", category: "culture", blurb: "Pick a favourite piece each and defend it.", position: 7, active: true },
  { id: "id-cocktail-bar", slug: "cocktail-bar", title: "Cocktail bar", category: "food-drink", blurb: "Order for each other and see who knows who better.", position: 8, active: true },
  { id: "id-climbing", slug: "climbing", title: "Indoor climbing", category: "active", blurb: "Bouldering for beginners. Chalk hands, big grins.", position: 9, active: true },
  { id: "id-live-music", slug: "live-music", title: "Live music", category: "entertainment", blurb: "A small gig, a local band, or whatever's on tonight.", position: 10, active: true },
  { id: "id-hike", slug: "hike", title: "Go for a hike", category: "outdoors", blurb: "A trail, a view at the top and snacks you've earned.", position: 11, active: true },
  { id: "id-board-game-cafe", slug: "board-game-cafe", title: "Board game cafe", category: "chill", blurb: "Hundreds of games, one winner, lots of trash talk.", position: 12, active: true },
  { id: "id-street-food", slug: "street-food", title: "Street food crawl", category: "food-drink", blurb: "Share a bit of everything from as many stalls as you can.", position: 13, active: true },
  { id: "id-mini-golf", slug: "mini-golf", title: "Mini golf", category: "active", blurb: "Windmills, loop-the-loops and suspiciously creative scoring.", position: 14, active: true },
  { id: "id-comedy-show", slug: "comedy-show", title: "Comedy show", category: "entertainment", blurb: "Stand-up or improv. Sit in the front row if you dare.", position: 15, active: true },
  { id: "id-farmers-market", slug: "farmers-market", title: "Market wander", category: "outdoors", blurb: "Browse stalls, taste samples, go home with something odd.", position: 16, active: true },
  { id: "id-cooking-together", slug: "cooking-together", title: "Cook something new", category: "food-drink", blurb: "Pick a recipe neither of you has made and cook it together.", position: 17, active: true },
  { id: "id-escape-room", slug: "escape-room", title: "Escape room", category: "entertainment", blurb: "Sixty minutes, one locked room, find out who stays calm.", position: 18, active: true },
  { id: "id-theatre", slug: "theatre", title: "Theatre or a show", category: "culture", blurb: "A play, a musical or something experimental and confusing.", position: 19, active: true },
  { id: "id-cycling", slug: "cycling", title: "Bike ride", category: "active", blurb: "Rent bikes and ride somewhere you'd never walk to.", position: 20, active: true },
  { id: "id-dessert-run", slug: "dessert-run", title: "Dessert run", category: "food-drink", blurb: "Skip dinner, go straight to the good part.", position: 21, active: true },
  { id: "id-stargazing", slug: "stargazing", title: "Stargazing", category: "outdoors", blurb: "Find somewhere dark, look up and make up constellations.", position: 22, active: true },
  { id: "id-spa-day", slug: "spa-day", title: "Spa or massage", category: "chill", blurb: "Do absolutely nothing, but professionally.", position: 23, active: true },
  { id: "id-karaoke", slug: "karaoke", title: "Karaoke", category: "entertainment", blurb: "Private room, questionable song choices, no judgement.", position: 24, active: true },
  { id: "id-workshop", slug: "workshop", title: "Try a class", category: "culture", blurb: "Pottery, painting, dance: learn something badly together.", position: 25, active: true },
];

export const byTitle = (title: string): FixtureActivity => {
  const row = CATALOGUE.find((a) => a.title === title);
  if (!row) throw new Error(`No fixture activity titled "${title}"`);
  return row;
};
