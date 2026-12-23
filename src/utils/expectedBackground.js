// Lets a self-initiated action (e.g. opening an external link) mark that an
// upcoming 'background' transition is expected, so the hide-wallet relock
// listener in components/main.js can tell that apart from the user actually
// switching away. A plain module-level flag is enough - nothing renders off
// this, it's just read once at the moment the app backgrounds.
//
// When the link or sheet does not open, no background follows: take the mark
// back with consumeExpectedBackground(), or it excuses the next real one.
let expected = false;

export const markExpectedBackground = () => {
  expected = true;
};

export const consumeExpectedBackground = () => {
  const wasExpected = expected;
  expected = false;
  return wasExpected;
};
