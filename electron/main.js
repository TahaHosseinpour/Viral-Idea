// Electron main process.
//
// On launch it:
//   1. Starts the Express server in-process (no Docker, no terminal).
//   2. Points the app's data folder at a writable per-user location.
//   3. Opens a window showing the panel at http://localhost:<port>.
//
// The packaged app bundles Node + Electron, so the end user just double-clicks
// the installer and runs it — server and panel come up automatically.
import { app, BrowserWindow, shell, dialog } from "electron";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Desktop mode → skip login. Store data in the OS user-data dir so it survives
// app updates and is always writable (the app bundle itself is read-only).
process.env.DESKTOP        = "1";
process.env.VIRAL_DATA_DIR = path.join(app.getPath("userData"), "data");
process.env.PORT           = process.env.PORT || "3000";

const PORT = Number(process.env.PORT);
let mainWindow;

async function boot() {
  // Import after env vars are set so the server reads them correctly.
  const serverUrl = pathToFileURL(path.resolve(__dirname, "..", "web", "server.js")).href;
  const { startServer } = await import(serverUrl);
  await startServer(PORT);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 380,
    title: "Viral Finder",
    icon: path.resolve(__dirname, "..", "build", "icon.png"),
    backgroundColor: "#faf8f4",
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });

  mainWindow.loadURL(`http://localhost:${PORT}`);

  // Open external links (post permalinks) in the user's real browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

// Single-instance lock — a second launch focuses the existing window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await boot();
      createWindow();
    } catch (err) {
      dialog.showErrorBox("Viral Finder failed to start", String(err?.stack || err));
      app.quit();
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
