// Easy to say out loud and to type on a phone
const WORDS =
  "Apple Bagel Basil Beans Berry Bread Broth Butter Cake Carrot Celery Cheese Cherry Chili Cocoa Coffee Cookie Curry Donut Fennel Ginger Grape Gravy Honey Kale Lemon Lentil Lime Mango Maple Melon Mint Muffin Noodle Nutmeg Oats Olive Onion Orange Papaya Pasta Peach Peanut Pepper Pickle Plum Potato Pretzel Pumpkin Radish Ravioli Rice Salsa Sesame Soup Spinach Squash Sugar Taco Thyme Toast Tomato Vanilla Waffle".split(
    " ",
  );

/** For example Basil-Mango-Toast-4821: about 2.6 billion possibilities. */
export function suggestPassword(): string {
  const [a, b, c, n] = crypto.getRandomValues(new Uint32Array(4));
  const words = [a, b, c].map((x) => WORDS[x % WORDS.length]);
  return `${words.join("-")}-${String(n % 10_000).padStart(4, "0")}`;
}

/** Matches the Cognito user pool's password rules. */
export function isValidPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9\s]/].every((r) => r.test(password))
  );
}
