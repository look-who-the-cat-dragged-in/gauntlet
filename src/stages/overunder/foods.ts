import type { OUItem } from './types';

/**
 * Everyday US grocery items and how many ingredients are on their labels.
 *
 * HOW WE COUNT: each ingredient on the label counts once. Anything in
 * brackets belongs to the ingredient before it ("Enriched flour (wheat
 * flour, niacin, …)" is ONE). Everything after "contains 2% or less of" still
 * counts, one each. That rule is printed in the stage's instructions too.
 *
 * WHY MARGINS: recipes change and stores carry different sizes and
 * versions. Every item has a `margin` — how far any over/under line (or a
 * head-to-head opponent) must sit from its count — that grows with how long
 * and changeable its label is. A one-or-two-ingredient difference on the box
 * in your pantry can't flip an answer.
 *
 * `source` is for you, not the players (it's never sent to them):
 *   'checked'  — matched against a published label (manufacturer or retailer
 *                listing) while building this list, December 2026.
 *   'label'    — from the well-known current US label; worth a glance at the
 *                box if you want to be certain.
 */
export interface IngredientFood extends OUItem {
  margin?: number;
  source?: 'checked' | 'label';
}

const f = (id: string, name: string, count: number, note: string, margin: number, source: IngredientFood['source']): IngredientFood => ({
  id,
  name,
  count,
  note,
  margin,
  source,
});

export const INGREDIENT_FOODS: IngredientFood[] = [
  // ---- Three or fewer (the ones that surprise people) ----
  f('lays', 'Lay’s Classic potato chips', 3, 'Potatoes, oil, salt. That’s it.', 2, 'label'),
  f('fritos', 'Fritos Original corn chips', 3, 'Corn, corn oil, salt.', 2, 'label'),
  f('triscuit', 'Triscuit Original crackers', 3, 'Whole grain wheat, oil, sea salt.', 2, 'label'),
  f('larabar', 'Larabar Peanut Butter Cookie', 3, 'Dates, peanuts, sea salt — the cookie is a lie.', 2, 'label'),
  f('parm', 'Kraft Grated Parmesan (the green can)', 3, 'Parmesan, cellulose powder (anti-caking) and potassium sorbate.', 2, 'label'),
  f('kettle', 'Kettle Brand Sea Salt chips', 3, 'Potatoes, oil, sea salt.', 2, 'label'),
  f('tostitos', 'Tostitos Scoops!', 3, 'Corn, vegetable oil, salt.', 2, 'label'),
  // ---- A handful ----
  f('frank', 'Frank’s RedHot Original', 5, 'Cayenne peppers, vinegar, water, salt, garlic powder.', 2, 'label'),
  f('haagen', 'Häagen-Dazs Vanilla ice cream', 5, 'Cream, skim milk, cane sugar, egg yolks, vanilla extract.', 2, 'label'),
  f('coke', 'Coca-Cola Classic', 6, 'Carbonated water, HFCS, caramel color, phosphoric acid, natural flavors, caffeine.', 2, 'label'),
  f('jif', 'Jif Creamy peanut butter', 6, 'Peanuts and sugar, then molasses, hydrogenated oils, mono- and diglycerides, salt.', 2, 'label'),
  f('spam', 'SPAM Classic', 6, 'Pork with ham, salt, water, potato starch, sugar, sodium nitrite.', 2, 'label'),
  f('breyers', 'Breyers Natural Vanilla ice cream', 6, 'Milk, cream, sugar, tara gum, natural flavor, vanilla bean.', 2, 'label'),
  f('cholula', 'Cholula Original hot sauce', 6, 'Water, peppers, salt, vinegar, spices, xanthan gum.', 2, 'label'),
  f('nutella', 'Nutella', 7, 'Sugar first, palm oil second, hazelnuts third.', 2, 'checked'),
  f('peeps', 'Peeps marshmallow chicks', 7, 'Sugar, corn syrup, gelatin, then a sprinkle of extras and carnauba wax.', 2, 'label'),
  f('mms', 'M&M’s Milk Chocolate', 7, 'The milk chocolate (with its own list in brackets) counts as one.', 2, 'label'),
  f('heinz', 'Heinz Tomato Ketchup', 8, 'Tomato concentrate, vinegar, HFCS, corn syrup, salt, spice, onion powder, natural flavoring.', 2, 'label'),
  f('sriracha', 'Huy Fong Sriracha', 8, 'Chili, sugar, salt, garlic, vinegar, and three preservatives/thickeners.', 2, 'label'),
  f('cheezit', 'Cheez-It Original', 8, 'Flour, oil, cheese, then salt, paprika, yeast, paprika extract and soy lecithin.', 2, 'label'),
  f('rxbar', 'RXBAR Chocolate Sea Salt', 8, 'Famous for printing its ingredients on the front of the wrapper.', 2, 'label'),
  // ---- Ten-ish ----
  f('hellmanns', 'Hellmann’s Real Mayonnaise', 9, 'Oil, water, eggs, vinegar, salt, sugar, lemon juice, EDTA, natural flavors.', 2, 'label'),
  f('pringles', 'Pringles Original', 9, 'Not just potato: corn flour, rice flour and wheat starch are in there too.', 2, 'label'),
  f('wheatthins', 'Wheat Thins Original', 9, 'Two flours, oil, sugar, cornstarch, malt syrup, refiner’s syrup, salt, leavening.', 2, 'label'),
  f('skittles', 'Skittles Original', 10, 'All the colors together count as one ingredient (they’re in brackets).', 2, 'checked'),
  f('snickers', 'Snickers bar', 10, 'Milk chocolate, peanuts, corn syrup, sugar, palm oil, skim milk, lactose, salt, egg whites, flavor.', 2, 'label'),
  f('naturevalley', 'Nature Valley Oats ’n Honey bar', 10, 'Oats, sugar, oil, rice flour, honey, salt, brown sugar syrup, baking soda, soy lecithin, flavor.', 2, 'label'),
  f('campbells', 'Campbell’s Tomato Soup (condensed)', 10, 'Yes, there’s high fructose corn syrup in tomato soup.', 3, 'label'),
  f('oreo', 'Oreo cookies', 11, 'Two different oils, plus both cocoa AND chocolate.', 2, 'checked'),
  f('gatorade', 'Gatorade Lemon-Lime', 11, 'Water, sugar, dextrose, citric acid, salts… and glycerol ester of rosin. And Yellow 5.', 3, 'label'),
  f('coolwhip', 'Cool Whip Original', 12, 'Water and hydrogenated oil come before any cream does.', 3, 'label'),
  f('twizzlers', 'Twizzlers Strawberry Twists', 13, 'Corn syrup and wheat flour lead the list.', 3, 'label'),
  f('newtons', 'Newtons Fig bars', 15, 'Figs first — then two kinds of flour and three kinds of sweetener.', 3, 'checked'),
  // ---- The long ones ----
  f('velveeta', 'Velveeta (the original block)', 17, 'Milk is first… and then it’s a chemistry set.', 4, 'label'),
  f('poptarts', 'Pop-Tarts Frosted Strawberry', 26, 'Dried strawberries, pears AND apples — plus Red 40, Yellow 6 and Blue 1.', 4, 'checked'),
  f('doritos', 'Doritos Nacho Cheese', 26, 'Corn, oil and maltodextrin, then 23 seasonings — including two kinds of cheese.', 4, 'checked'),
];
