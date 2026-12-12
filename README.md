# SourceAnt design

The pieces every SourceAnt surface is built from: the colour tokens, the
primitives, and the graph renderer.

It exists because the alternative was copying. A design copied by hand drifts
the moment either copy changes, and the drift is invisible until somebody
notices the two products no longer look like one.

## What is in it, and what is not

Tokens, and the pieces a screen is assembled from: `Avatar`, `Badge`, `Button`,
`Canvas`, `CanvasCard`, `Card`, `Field`, `Input`, `ItemCard`, `Logo`, `Modal`,
`GlobalSearch`, `PageHead`, `Select`, `Table`, `Tabs`, `Textarea`, `CodeGraph`,
`CodeView` and `Diff`. `src/index.js` is the list that is actually true.

Nothing that knows what a workspace, a review or a proposal is. Those belong to
whichever application has them, and a package that grew to hold them would be
that application wearing a different name. The one exception is
`@sourceant/design/specs`: a Flowspec spec reads the same in the web dashboard
and on a developer's machine, so its screens are drawn once, here. They never
fetch anything; the application hands them data and, for the assistant, the
calls that reach its conversation.

## Using it

Pin it by commit. There are no releases: this moves with the products that use
it, and a version number would be a promise nobody is keeping yet. A pinned
commit costs nothing and stops a change here breaking a build there.

```json
{
  "dependencies": {
    "@sourceant/design": "github:sourceant/design#<commit>"
  }
}
```

Take the Tailwind preset, and say which of your own files to scan:

```js
import design from '@sourceant/design/tailwind'

export default {
  presets: [design],
  content: ['./index.html', './src/**/*.{js,ts,vue}'],
}
```

Import the tokens once, before anything else:

```js
import '@sourceant/design/tokens.css'
```

Then use what you need:

```js
import { Button, Card, CodeGraph } from '@sourceant/design'
```

Source is shipped rather than a build, because every consumer already compiles
Vue. Vite needs to be told not to pre-bundle it:

```js
export default defineConfig({
  optimizeDeps: { exclude: ['@sourceant/design'] },
})
```

## Code

`CodeView` shows a whole file and `Diff` shows a patch. Both colour code by the
file's extension with Shiki, which is a peer dependency, including Flowspec
(`.flow`). `highlight(path, code)` gives the same tokens to a screen that draws
its own lines. Every row of the new side carries `id="L<n>"`, so a link can land
on it:

```vue
<CodeView path="checkout.flow" :source="spec.source" :remarks="diagnostics" />
<Diff path="src/app.py" change="modified" :patch="file.patch" :notes="notes" />
```

A `Diff` given only `patch` and `notes` looks as it did before, without colour.

## Specs

```js
import { SpecPlayer, SpecAssistant, filters, approval } from '@sourceant/design/specs'
```

`SpecPlayer` plays a scenario as a map, a sequence or a state machine.
`SpecDocument`, `SpecReview`, `SpecFinding`, `SpecCode` and `SpecRef` show the
rest of a spec. `SpecAssistant` takes a `service` with `conversation`, `say`
and `revert`, so each application points it at its own backend. The model
(`@sourceant/design/specs/model`) holds the types and what the screens decide:
which filters to offer, why approval is closed, what to suggest asking.

## Themes

Dark is the default. A `.light` class on the root element switches it; the
tokens are defined for both and nothing else needs to know which is on.

## Licence

MIT.
