// A COMPONENT is a function that returns what should appear on screen.
// Its name must start with a capital letter so React knows it's a component.

// PROPS are the inputs a component receives, like arguments to a function.
// This TypeScript "type" describes them: Greeting needs a `name` that is text.
type GreetingProps = {
  name: string
}

export function Greeting({ name }: GreetingProps) {
  // The HTML-looking code below is JSX. Curly braces { } let us put
  // JavaScript values inside it — here, whatever name we were given.
  return <h1 className="greeting">Hello, {name}</h1>
}
