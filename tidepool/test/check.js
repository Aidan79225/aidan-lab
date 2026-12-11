export function check(name, body) {
  try {
    body();
  } catch (error) {
    console.error(`✖ ${name}`);
    if (error instanceof Error) {
      const said = error.message;
      error.message = `${name}: ${said}`;
      error.stack = String(error.stack).replace(said, error.message);
    }
    throw error;
  }
}
