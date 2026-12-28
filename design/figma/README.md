# Cogni design file (Figma)

A local Figma plugin that builds the iPhone app as an organised design file: variables, styles, components and screens. No network, no build step.

1. Open **Figma desktop** and make a new, empty design file.
2. Menu bar: **Plugins > Development > Import plugin from manifest...** and pick `design/figma/manifest.json`.
3. **Plugins > Development > Cogni design file**. Wait for the "done" message.

- It runs once per file and never edits or deletes what is there. For a fresh version, run it in a new file.
- Install Apple's **SF Pro** first for exact type; without it the file uses Inter.
- Free Figma teams allow one variable mode (Dark only) and three pages per file. The plugin adapts and says so.
- If something fails, that part is skipped and listed in Plugins > Development > Show/Hide console.
