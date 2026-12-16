import type { OUItem } from './types';

/**
 * Everyday US grocery items and EVERY ingredient on their labels.
 * ─────────────────────────────────────────────────────────────────────────
 *
 * HOW WE COUNT — "the allergy-parent rule" (December 2026 rewrite)
 *   Count it the way a hyper-vigilant parent reading the box for allergens
 *   would: if it's on the label, it counts.
 *
 *   • Brackets are opened up. "Enriched flour (wheat flour, niacin, reduced
 *     iron, thiamine mononitrate, riboflavin, folic acid)" is SIX ingredients,
 *     not one. The bracket's name itself ("enriched flour", "milk chocolate",
 *     "cheddar cheese") is a container, so it isn't counted on top.
 *   • Every "and/or" option counts. "Vegetable oil (canola, corn, soybean
 *     and/or sunflower)" is four — any of them could be in your bag.
 *   • Every colour counts on its own (Red 40 and Red 40 Lake are two).
 *   • "Natural and artificial flavors" is two.
 *   • A word that appears twice (sugar in the chocolate AND in the main
 *     list) is still one ingredient — it's the same thing in your kid.
 *   • Not counted: "contains 2% or less of" (a phrase), "color added" (a
 *     phrase), and anything added to the PACKAGING rather than the food
 *     (e.g. "BHT added to packaging material") — those go in the note.
 *
 *   Each food below carries its full flattened `list`, and its `count` is
 *   simply `list.length`, so the number and the list can never disagree
 *   (tests/familystages.test.ts checks this too).
 *
 * WHY MARGINS: recipes change and stores carry different sizes and plants.
 * Every item has a `margin` — how far any over/under line (or head-to-head
 * opponent) must sit from its count — that grows with how long and
 * changeable its label is, so a one-or-two-ingredient difference on the box
 * in your pantry can't flip an answer.
 *
 * `source` / `ref` are for the game master only (never sent to players):
 * every entry was matched against a published US label (manufacturer site
 * or a grocery listing of the current package) in December 2026; `ref`
 * says where.
 */
export interface IngredientFood extends OUItem {
  margin: number;
  source: 'checked';
  list: string[];
  ref: string;
}

/**
 * Builds one food. `count` is derived from the list on purpose.
 * @param id     stable id — "Update starter foods" in the editor matches on it, so never rename one
 * @param name   what players see
 * @param list   every ingredient, flattened (see the rule above)
 * @param note   shown after the guess
 * @param margin this item's own safety margin
 * @param ref    where the label was checked (GM-only)
 */
const f = (id: string, name: string, list: string[], note: string, margin: number, ref: string): IngredientFood => ({
  id,
  name,
  count: list.length,
  note,
  margin,
  source: 'checked',
  list,
  ref,
});

/** The five vitamins/minerals US law adds to "enriched" flour — they appear on a lot of labels. */
const ENRICHED = ['wheat flour', 'niacin', 'reduced iron', 'thiamine mononitrate (vitamin B1)', 'riboflavin (vitamin B2)', 'folic acid'];

export const INGREDIENT_FOODS: IngredientFood[] = [
  // ---- Three to five (the ones that surprise people) ----
  f('triscuit', 'Triscuit Original crackers', ['whole grain wheat', 'canola oil', 'sea salt'], 'Wheat, oil, salt — genuinely three.', 2, 'snackworks.com'),
  f('larabar', 'Larabar Peanut Butter Cookie', ['dates', 'peanuts', 'sea salt'], 'Dates, peanuts, sea salt — the "cookie" is a lie.', 2, 'larabar.com'),
  f('fritos', 'Fritos Original corn chips', ['corn', 'corn oil', 'canola oil', 'salt'], 'Corn, oil (corn and/or canola), salt. Both oils count — either could be in the bag.', 2, 'Kroger 12.5 oz listing'),
  f('kettle', 'Kettle Brand Sea Salt chips', ['potatoes', 'canola oil', 'sunflower oil', 'safflower oil', 'sea salt'], 'Potatoes and sea salt, fried in canola, sunflower and/or safflower oil.', 2, 'Whole Foods 7.5 oz listing'),
  f('tostitos', 'Tostitos Scoops!', ['corn', 'corn oil', 'canola oil', 'sunflower oil', 'salt'], 'Corn and salt, plus three possible oils. Some bags add soybean oil and "whole corn" too.', 3, 'Kroger 12 oz listing (Target lists a 7-ingredient version)'),
  f('frank', 'Frank’s RedHot Original', ['aged cayenne red peppers', 'distilled vinegar', 'water', 'salt', 'garlic powder'], 'Cayenne, vinegar, water, salt, garlic powder. That’s the lot.', 2, 'McCormick for Chefs'),
  f('haagen', 'Häagen-Dazs Vanilla ice cream', ['cream', 'skim milk', 'cane sugar', 'egg yolks', 'vanilla extract'], 'Cream, skim milk, cane sugar, egg yolks, vanilla extract. Contains milk and egg.', 2, 'H-E-B listing'),
  // ---- Six to nine ----
  f('lays', 'Lay’s Classic potato chips', ['potatoes', 'canola oil', 'corn oil', 'soybean oil', 'sunflower oil', 'salt'], 'The bag brags "three ingredients" — but the oil is canola, corn, soybean and/or sunflower. Soy is on the allergen line.', 2, 'current bag listing ("Contains: soybeans")'),
  f('parm', 'Kraft Grated Parmesan (the green can)', ['pasteurized part-skim milk', 'cheese culture', 'salt', 'enzymes', 'cellulose powder', 'potassium sorbate'], 'The cheese itself is four; then cellulose (anti-caking) and potassium sorbate.', 2, 'ShopRite listing, UPC 021000615315'),
  f('coke', 'Coca-Cola Classic', ['carbonated water', 'high fructose corn syrup', 'caramel color', 'phosphoric acid', 'natural flavors', 'caffeine'], 'Carbonated water, HFCS, caramel color, phosphoric acid, natural flavors, caffeine.', 2, 'us.coca-cola.com'),
  f('spam', 'SPAM Classic', ['pork with ham', 'salt', 'water', 'modified potato starch', 'sugar', 'sodium nitrite'], 'Hormel’s famous "six simple ingredients" — and it really is six.', 2, 'spam.com'),
  f('breyers', 'Breyers Natural Vanilla ice cream', ['milk', 'cream', 'sugar', 'skim milk', 'tara gum', 'natural flavor'], 'Milk, cream, sugar, skim milk… and tara gum, a thickener from a Peruvian seed pod.', 3, 'breyers.com (some tubs also list vanilla beans)'),
  f('jif', 'Jif Creamy peanut butter', ['roasted peanuts', 'sugar', 'molasses', 'fully hydrogenated rapeseed oil', 'fully hydrogenated soybean oil', 'mono- and diglycerides', 'salt'], 'Peanuts and sugar, then molasses, two hydrogenated oils (rapeseed AND soybean), mono- and diglycerides, salt.', 2, 'ShopRite 16 oz listing'),
  f('nutella', 'Nutella', ['sugar', 'palm oil', 'hazelnuts', 'skim milk', 'cocoa', 'soy lecithin', 'vanillin'], 'Sugar first, palm oil second, hazelnuts third. Tree nuts, milk AND soy.', 2, 'nutella.com/us (some jars add whey)'),
  f('peeps', 'Peeps yellow marshmallow chicks', ['sugar', 'corn syrup', 'gelatin', 'Yellow 5 (tartrazine)', 'potassium sorbate', 'natural flavors', 'carnauba wax'], 'Sugar, corn syrup, gelatin (from pork), Yellow 5, a preservative, flavor — and carnauba wax.', 2, 'Kroger listing, UPC 070970000007'),
  f('heinz', 'Heinz Tomato Ketchup', ['tomato concentrate', 'distilled vinegar', 'high fructose corn syrup', 'corn syrup', 'salt', 'spice', 'onion powder', 'natural flavoring'], 'Two corn syrups (HFCS and regular) in one bottle.', 2, 'Hannaford / ShopRite listings'),
  f('sriracha', 'Huy Fong Sriracha', ['chili', 'sugar', 'salt', 'garlic', 'distilled vinegar', 'potassium sorbate', 'sodium bisulfite', 'xanthan gum'], 'Contains sulfites (sodium bisulfite) — worth knowing for anyone sensitive.', 2, 'Brookshire’s / Albertsons listings'),
  f('rxbar', 'RXBAR Chocolate Sea Salt', ['dates', 'egg whites', 'cashews', 'almonds', 'chocolate', 'cocoa', 'natural flavors', 'sea salt'], 'Famous for printing its ingredients on the front. Egg and two tree nuts.', 2, 'Kroger / Walmart listings'),
  f('cholula', 'Cholula Original hot sauce', ['water', 'arbol peppers', 'piquin peppers', 'salt', 'vinegar', 'garlic powder', 'spices', 'xanthan gum'], '"Peppers (arbol and piquin)" is two kinds of pepper — so eight, not seven.', 3, 'Hannaford listing'),
  f('wheatthins', 'Wheat Thins Original', ['whole grain wheat flour', 'canola oil', 'sugar', 'cornstarch', 'malt syrup (from corn and barley)', 'salt', 'refiner’s syrup', 'calcium phosphate', 'baking soda'], 'Three sweeteners (sugar, malt syrup, refiner’s syrup). BHT is added to the bag liner, not the crackers.', 2, 'snackworks.com'),
  // ---- Ten-ish ----
  f('hellmanns', 'Hellmann’s Real Mayonnaise', ['soybean oil', 'water', 'whole eggs', 'distilled vinegar', 'egg yolks', 'salt', 'sugar', 'lemon juice concentrate', 'calcium disodium EDTA', 'natural flavors'], 'Ten — including calcium disodium EDTA "to protect quality".', 2, 'hellmanns.com FAQ'),
  f('naturevalley', 'Nature Valley Oats ’n Honey bar', ['whole grain oats', 'sugar', 'canola oil', 'sunflower oil', 'rice flour', 'honey', 'salt', 'brown sugar syrup', 'baking soda', 'soy lecithin', 'natural flavor'], 'Three sweeteners: sugar, honey and brown sugar syrup. Contains soy.', 2, 'naturevalley.com / Target listing'),
  f('gatorade', 'Gatorade Lemon-Lime', ['water', 'sugar', 'dextrose', 'citric acid', 'salt', 'sodium citrate', 'monopotassium phosphate', 'gum arabic', 'glycerol ester of rosin', 'natural flavor', 'Yellow 5'], 'Glycerol ester of rosin is made from pine-tree resin. Also Yellow 5.', 2, 'current 20 oz bottle listing'),
  f('campbells', 'Campbell’s Tomato Soup (condensed)', ['water', 'tomato paste', 'wheat flour', 'sugar', 'salt', 'potassium salt', 'natural flavoring', 'citric acid', 'ascorbic acid (vitamin C)', 'celery extract', 'garlic oil'], 'Newer cans swapped high fructose corn syrup for sugar — the older can also came to 11. Contains wheat.', 3, 'campbells.com (older can: CVS listing)'),
  f('pringles', 'Pringles Original', ['dried potatoes', 'corn oil', 'cottonseed oil', 'high oleic soybean oil', 'sunflower oil', 'degerminated yellow corn flour', 'cornstarch', 'rice flour', 'maltodextrin', 'mono- and diglycerides', 'salt', 'wheat starch'], 'Not just potato: corn flour, rice flour, wheat starch — and four possible oils.', 2, 'Walmart variety-pack listing'),
  f('snickers', 'Snickers bar', ['sugar', 'cocoa butter', 'chocolate', 'skim milk', 'lactose', 'milkfat', 'soy lecithin', 'artificial flavor', 'peanuts', 'corn syrup', 'palm oil', 'salt', 'egg whites'], 'Open up the milk chocolate and it’s 13. Peanuts, milk, egg and soy.', 3, 'Mars US label (milk chocolate bracket opened)'),
  // ---- The long ones ----
  f('coolwhip', 'Cool Whip Original', ['water', 'corn syrup', 'high fructose corn syrup', 'hydrogenated coconut oil', 'hydrogenated palm kernel oil', 'skim milk', 'light cream', 'sodium caseinate', 'natural flavor', 'artificial flavor', 'xanthan gum', 'guar gum', 'modified food starch', 'polysorbate 60', 'sorbitan monostearate', 'sodium polyphosphate', 'beta carotene'], 'Water and two corn syrups come before any cream — and the cream is under 2%.', 3, 'H-E-B / Target listings'),
  f('oreo', 'Oreo cookies', [...ENRICHED, 'sugar', 'palm oil', 'soybean oil', 'canola oil', 'cocoa (processed with alkali)', 'high fructose corn syrup', 'baking soda', 'calcium phosphate', 'salt', 'soy lecithin', 'chocolate', 'artificial flavor'], 'The enriched flour alone is six. Then three oils, both cocoa AND chocolate.', 3, 'current king-size listing'),
  f('velveeta', 'Velveeta (the original block)', ['milk', 'water', 'whey', 'milk protein concentrate', 'milkfat', 'whey protein concentrate', 'sodium phosphate', 'salt', 'calcium phosphate', 'lactic acid', 'sorbic acid', 'sodium citrate', 'sodium alginate', 'enzymes', 'apocarotenal', 'annatto', 'cheese culture', 'vitamin A palmitate'], 'Milk first… and then a chemistry set. Six of the 18 are milk-based.', 3, 'Kraft Heinz list / Harris Teeter UPC 021000616893'),
  f('skittles', 'Skittles Original', ['sugar', 'corn syrup', 'hydrogenated palm kernel oil', 'citric acid', 'tapioca dextrin', 'modified corn starch', 'natural flavors', 'artificial flavors', 'sodium citrate', 'Red 40 Lake', 'Yellow 5 Lake', 'Yellow 6 Lake', 'Blue 2 Lake', 'Blue 1 Lake', 'Yellow 6', 'Red 40', 'Yellow 5', 'Blue 1', 'carnauba wax'], 'Nine separate colors. Older bags also had titanium dioxide (20).', 3, 'Mars US label'),
  f('twizzlers', 'Twizzlers Strawberry Twists', ['corn syrup', 'flour', 'niacin', 'ferrous sulfate', 'thiamin mononitrate', 'riboflavin', 'folic acid', 'sugar', 'cornstarch', 'palm oil', 'salt', 'artificial flavor', 'mono- and diglycerides', 'citric acid', 'potassium sorbate', 'Red 40', 'mineral oil', 'soy lecithin', 'glycerin'], 'Corn syrup and enriched wheat flour lead. Yes — mineral oil.', 3, 'Hershey label (Dollar Tree / OFF listing)'),
  f('cheezit', 'Cheez-It Original', [...ENRICHED, 'high oleic soybean oil', 'soybean oil', 'palm oil', 'canola oil', 'TBHQ', 'skim milk', 'whey protein', 'salt', 'cheese cultures', 'enzymes', 'annatto extract color', 'paprika', 'yeast', 'paprika extract color', 'soy lecithin'], 'Flour (6), oils + TBHQ (5), the cheese (6), then paprika, yeast, more color and soy.', 3, 'Kellanova label (Bashas listing)'),
  f('newtons', 'Newtons Fig bars', ['figs', 'whole grain wheat flour', 'invert sugar', ...ENRICHED, 'corn syrup', 'sugar', 'soybean oil', 'canola oil', 'palm oil', 'salt', 'baking soda', 'calcium lactate', 'malic acid', 'soy lecithin', 'sodium benzoate', 'natural flavor', 'artificial flavor', 'sulfur dioxide (sulfites)'], 'Figs first — then two flours, three sweeteners, and sulfites.', 4, 'snackworks.com'),
  f('mms', 'M&M’s Milk Chocolate', ['sugar', 'chocolate', 'skim milk', 'cocoa butter', 'lactose', 'milkfat', 'soy lecithin', 'salt', 'natural flavor', 'cornstarch', 'corn syrup', 'dextrin', 'Blue 1 Lake', 'Yellow 6', 'Red 40', 'Yellow 5', 'Blue 1', 'Yellow 6 Lake', 'Red 40 Lake', 'Yellow 5 Lake', 'Blue 2 Lake', 'Blue 2', 'carnauba wax', 'gum acacia'], 'Ten different colors in the shell alone.', 4, 'CVS listing (1.69 oz) / Mars US label'),
  f('poptarts', 'Pop-Tarts Frosted Strawberry', [...ENRICHED, 'corn syrup', 'high fructose corn syrup', 'dextrose', 'sugar', 'soybean oil', 'palm oil', 'TBHQ', 'bleached wheat flour', 'wheat starch', 'salt', 'dried strawberries', 'dried pears', 'dried apples', 'baking soda', 'sodium acid pyrophosphate', 'monocalcium phosphate', 'citric acid', 'gelatin', 'modified wheat starch', 'yellow corn flour', 'caramel color', 'xanthan gum', 'cornstarch', 'turmeric extract color', 'soy lecithin', 'Red 40', 'Yellow 6', 'Blue 1'], 'Four sugars, three fruits (strawberries, pears AND apples), gelatin, and Red 40, Yellow 6 and Blue 1.', 5, 'Walmart 12-ct listing'),
  f('doritos', 'Doritos Nacho Cheese', ['corn', 'sunflower oil', 'canola oil', 'corn oil', 'maltodextrin', 'salt', 'milk', 'cheese cultures', 'enzymes', 'whey', 'monosodium glutamate', 'buttermilk', 'whey protein concentrate', 'onion powder', 'corn flour', 'natural flavor', 'artificial flavor', 'dextrose', 'tomato powder', 'lactose', 'spices', 'Yellow 6', 'Yellow 5', 'Red 40', 'lactic acid', 'citric acid', 'sugar', 'garlic powder', 'skim milk', 'red and green bell pepper powder', 'disodium inosinate', 'disodium guanylate', 'potassium chloride', 'sodium caseinate'], 'Two cheeses (cheddar and romano), MSG plus two more flavor boosters, three colors.', 5, 'Frito-Lay label (OFF / CVS listings)'),
];
