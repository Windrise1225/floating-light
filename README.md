# Floating Light

An interactive study of liquid glass for the web. Scroll through photographs, text, and high-contrast grids. Drag the bottom toolbar or focus its handle and use the arrow keys. The other glass surfaces stay anchored to the page.

## Use it

- Open [the live demo](https://windrise1225.github.io/floating-light/#reuse). Both copy buttons work directly on the page.
- [PROMPT.md](PROMPT.md) contains the brief for coding assistants.
- [starter.html](starter.html) is a standalone HTML example with a fixed lens and a movable lens. Save it as an HTML file and open it directly. No package installation or web server is needed.
- **Copy component** copies only the script that registers the dependency-free **liquid-glass** element. The adjacent example shows the markup to add after that script. You can also load [liquid-glass.js](liquid-glass.js) from your own project.

## Adapt it

Give an image or canvas an ID and put that ID in the component's **backdrop** attribute. Position the component over the source and let its HTML children inherit its text color. Use a same-origin or CORS-enabled image with no padding or border around its pixels. For photos, **object-fit: cover** and **object-position** work inside the image box. The component uses a frosted CSS surface if the source is unavailable, the pane falls outside the source, or WebGL2 is unavailable. After repainting a source canvas or moving the element with a transform, call its **refresh()** method.

Use the starter for an independent integration. Its Canvas2D background supplies the pixels sampled by the WebGL2 shader. Replace the grid drawing with your own image or Canvas2D scene, then upload the updated canvas before drawing the glass. Set the glass position and dimensions in that canvas's coordinate space. Keep the actual buttons and labels in HTML.

The long demo mirrors its own DOM layout and photos into a background texture. [The renderer](src/renderer.js) transfers the texture and draws each pane. [The shader](src/glass.frag) defines the refraction, highlights, and luminance correction. The renderer samples the texture you supply. For a different DOM layout, mirror that layout into a canvas or use CSS backdrop blur as a fallback.

## Rebuild the static pages

Run from the repository root with Node.js:

    node src/package.cjs .

This regenerates index.html, site.js, starter.html, and liquid-glass.js. GitHub Pages can serve the root of the main branch directly.

## License and photos

The code, starter, and prompt are available under the [MIT License](LICENSE). The example photographs are offered under the [Unsplash License](https://unsplash.com/license).

- [Lake Braies by Francesco Ungaro](https://unsplash.com/photos/pWLwpVAYnB8)
- [Lakeside cabin by Luca Bravo](https://unsplash.com/photos/zAjdgNXsMeg)
