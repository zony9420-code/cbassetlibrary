const { app, BrowserWindow, ipcMain, dialog, protocol } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');

app.commandLine.appendSwitch('ignore-certificate-errors');

const USER_DATA_PATH = app.getPath('userData');
const ASSETS_DIR = path.join(USER_DATA_PATH, 'assets');
const DATA_FILE = path.join(USER_DATA_PATH, 'assets-data.json');
const FIRST_RUN_FLAG = path.join(USER_DATA_PATH, '.first_run');

// ✅ 第一次运行：清空旧数据（确保是全新系统）
async function resetOnFirstRun() {
  if (!require('fs').existsSync(FIRST_RUN_FLAG)) {
    console.log('🧹 首次运行，清空旧数据...');
    if (require('fs').existsSync(ASSETS_DIR)) {
      const files = await fs.readdir(ASSETS_DIR);
      for (const file of files) {
        await fs.unlink(path.join(ASSETS_DIR, file));
      }
    }
    await fs.writeFile(DATA_FILE, JSON.stringify([], null, 2));
    await fs.writeFile(FIRST_RUN_FLAG, 'done');
  }
}

resetOnFirstRun();

if (!require('fs').existsSync(ASSETS_DIR)) {
  require('fs').mkdirSync(ASSETS_DIR, { recursive: true });
}
if (!require('fs').existsSync(DATA_FILE)) {
  require('fs').writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
}

app.whenReady().then(() => {
  protocol.registerFileProtocol('asset', (request, callback) => {
    const url = request.url.replace('asset://', '');
    const decodedName = decodeURIComponent(url);
    const fullPath = path.join(ASSETS_DIR, decodedName);
    if (!fullPath.startsWith(ASSETS_DIR + path.sep)) {
      return callback({ statusCode: 403 });
    }
    callback(fullPath);
  });
});

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    }
  });

  win.loadFile('index.html');
};

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-assets', async () => {
  const data = await fs.readFile(DATA_FILE, 'utf8');
  return JSON.parse(data);
});

ipcMain.handle('add-asset', async (event, asset) => {
  const data = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
  const newAsset = { ...asset, id: Date.now().toString() };
  data.push(newAsset);
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
  return newAsset;
});

ipcMain.handle('delete-asset', async (event, id) => {
  let data = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
  const assetToDelete = data.find(item => item.id === id);
  if (assetToDelete) {
    const filePath = path.join(ASSETS_DIR, assetToDelete.url);
    if (require('fs').existsSync(filePath)) {
      await fs.unlink(filePath);
    }
  }
  data = data.filter(item => item.id !== id);
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
  return true;
});

ipcMain.handle('select-file', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [
      { name: '3D Models & Images', extensions: ['glb', 'gltf', 'png', 'jpg', 'jpeg'] }
    ]
  });
  if (canceled) return null;
  return filePaths[0].replace(/\\/g, '/');
});

ipcMain.handle('import-file', async (event, srcPath) => {
  if (!srcPath) return null;
  const ext = path.extname(srcPath).toLowerCase();
  const hash = crypto.createHash('md5').update(srcPath + Date.now()).digest('hex');
  const newFileName = `${hash}${ext}`;
  const destPath = path.join(ASSETS_DIR, newFileName);
  await fs.copyFile(srcPath, destPath);
  return newFileName;
});
