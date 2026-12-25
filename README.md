# STILL Photo Archive

**Browse 30 photographs. Filter by photographer. Keep your favourites.**

STILL is a gallery assignment built with React, Vite, and Tailwind CSS. It loads photographs from Picsum, preserves the supplied photographer credits, and saves favourites in the browser.

`React` · `Vite` · `Tailwind CSS` · `Picsum Photos`

| Browse | Filter | Save |
| --- | --- | --- |
| Explore the numbered gallery. | Narrow the view by the returned author name. | Keep a local favourites collection. |

## Run it

Double-click [Start Still.command](Start%20Still.command) on macOS or run these commands from the repository root. You need [Node.js](https://nodejs.org) 22.22.2 or newer in the 22 series, 24.15 or newer in the 24 series, or 26 and later. The launcher installs the dependencies when needed.

```sh
npm ci
npm run dev
```

Open the address from Vite. The gallery fetches photos from Picsum, so it needs an internet connection for the live gallery. If the photo service fails or takes longer than 15 seconds, the page shows an error with a **Try again** button. Tests use controlled data.

```sh
npm run build
npm test
```

[MIT](LICENSE) covers the application code. Photographs retain their respective rights. See [license scope](LICENSE-SCOPE.md).
