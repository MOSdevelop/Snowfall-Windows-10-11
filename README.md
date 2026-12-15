# FrostScreen

**FrostScreen** is an interactive Windows 10/11 desktop **Snow & Autumn Leaves (Herfstbladeren)** simulator and native Windows overlay builder. Test real-time particle physics over draggable desktop windows in the browser, then download a standalone Windows installer (`FrostScreen-Windows.zip` / `FrostScreen-Setup.bat`) that runs directly on your Windows desktop.

## Features

- **Winter Snow & Autumn Leaves (Herfstbladeren)**: Switch instantly between Winter Snow (`Circle`, `Star`, `Geometric`, `Crystal`, `Pixel`, `Bokeh`) and Autumn Leaves (`Birch`, `Maple`, `Ginkgo`, `Oak`, `Pixel`, `Warm Bokeh`) with golden/orange leaf piles.
- **Window & Taskbar Accumulation**: Particles settle naturally on the Windows taskbar and open window title bars, slide off when dragged, and stay properly clipped behind overlapping foreground windows.
- **Cartoon Penguin Crew & Snowman**: Dispatch a broom & snow-shovel penguin duo (or schedule an automatic timer every 10–60 minutes) to sweep drifts clean. Click penguins or the taskbar snowman to make them jump.
- **100% Native Windows 10 / 11 App**: Generates a standalone WPF overlay (`FrostScreen.exe`) compiled locally with the built-in Windows `.NET Framework 4.x` (`csc.exe`) — click-through, multi-monitor aware, single-instance System Tray controls, Windows startup toggle, and clean uninstaller.
- **Instant Link & QR Sharing**: Share your exact snow or autumn setup via direct download links or QR code.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Building for Production & GitHub Pages

```bash
npm run lint
npm run build
```

The production bundle is emitted to `dist/` using relative asset paths (`base: './'`), making it ready for static hosts and GitHub Pages.

## Installing on Windows 10 / 11

1. Click **Get Windows App** in the FrostScreen header to download `FrostScreen-Windows.zip` (or use **Direct Setup (.bat)**).
2. Extract the `.zip` archive and double-click `FrostScreen-Setup.bat`.
3. If Windows SmartScreen prompts for an unsigned batch/executable, choose **More info** -> **Run anyway**.
4. Follow the FrostScreen Setup Wizard and use the icon in your Windows System Tray (bottom-right) anytime to switch between **Winter Snow** and **Autumn Leaves**, customize particles, or uninstall.
