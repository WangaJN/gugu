// A COMPONENT is a function that returns what should appear on screen.
// Its name must start with a capital letter so React knows it's a component.

// PROPS are the inputs a component receives, like arguments to a function.
type GreetingProps = {
  name: string
  hour: number // 0–23, in Grandma's time zone
}

// A plain helper function (not a component), private to this file.
function greetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function Greeting({ name, hour }: GreetingProps) {
  // Curly braces { } put JavaScript values inside JSX.
  return (
    <h1 className="greeting">
      {greetingForHour(hour)}, {name}
    </h1>
  )
}
