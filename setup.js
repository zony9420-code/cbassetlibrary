const fs = require('fs');
const path = require('path');

// ===== package.json =====
const packageJson = `{
  "name": "my-asset-library",
  "version": "1.0.0",
  "description": "本地 3D 资源管理库（带密码 & 权限控制）",
  "main": "main.js",
  "scripts": {
    "start": "electron ."
  },
  "devDependencies": {
    "electron": "^28.0.0"
  }
}`;

// ===== main.js =====
const mainJs = `const { app, BrowserWindow, ipcMain, dialog, protocol } = require('electron');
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
  return filePaths[0].replace(/\\\\/g, '/');
});

ipcMain.handle('import-file', async (event, srcPath) => {
  if (!srcPath) return null;
  const ext = path.extname(srcPath).toLowerCase();
  const hash = crypto.createHash('md5').update(srcPath + Date.now()).digest('hex');
  const newFileName = \`\${hash}\${ext}\`;
  const destPath = path.join(ASSETS_DIR, newFileName);
  await fs.copyFile(srcPath, destPath);
  return newFileName;
});
`;

// ===== preload.js =====
const preloadJs = `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAssets: () => ipcRenderer.invoke('get-assets'),
  addAsset: (asset) => ipcRenderer.invoke('add-asset', asset),
  deleteAsset: (id) => ipcRenderer.invoke('delete-asset', id),
  selectFile: () => ipcRenderer.invoke('select-file'),
  importFile: (filePath) => ipcRenderer.invoke('import-file', filePath)
});`;

// ===== index.html =====
const indexHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>3D 资源库 - 带密码验证</title>
    <script crossorigin src="https://cdn.jsdelivr.net/npm/react@18/umd/react.development.js"></script>
    <script crossorigin src="https://cdn.jsdelivr.net/npm/react-dom@18/umd/react-dom.development.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/@babel/standalone/babel.min.js"></script>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.jsdelivr.net/npm/lucide@latest"></script>
    <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js"></script>
    <style>
        body { font-family: sans-serif; background-color: #0f172a; color: #e2e8f0; margin: 0; }
        .glass-panel { background: rgba(30, 41, 59, 0.7); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.1); }
        ::-webkit-scrollbar { width: 8px; }
        ::-webkit-scrollbar-track { background: #0f172a; }
        ::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
    </style>
</head>
<body>
    <div id="root"></div>
    <script type="text/babel">
        const { useState, useEffect, useRef } = React;

        const ThreeViewer = ({ modelUrl }) => {
            const mountRef = useRef(null);
            useEffect(() => {
                if (!mountRef.current) return;
                const scene = new THREE.Scene();
                scene.background = new THREE.Color(0x1e293b);
                const camera = new THREE.PerspectiveCamera(75, mountRef.current.clientWidth / mountRef.current.clientHeight, 0.1, 1000);
                camera.position.z = 5;
                const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
                renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
                mountRef.current.appendChild(renderer.domElement);
                const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
                scene.add(ambientLight);
                const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
                directionalLight.position.set(5, 10, 7.5);
                scene.add(directionalLight);
                const controls = new THREE.OrbitControls(camera, renderer.domElement);
                
                const loadUrl = 'asset://' + encodeURIComponent(modelUrl);

                if (loadUrl.endsWith('.glb') || loadUrl.endsWith('.gltf')) {
                    const loader = new THREE.GLTFLoader();
                    loader.load(loadUrl, (gltf) => {
                        const model = gltf.scene;
                        const box = new THREE.Box3().setFromObject(model);
                        const center = box.getCenter(new THREE.Vector3());
                        const size = box.getSize(new THREE.Vector3());
                        const maxDim = Math.max(size.x, size.y, size.z);
                        camera.position.z = maxDim * 2;
                        model.position.sub(center);
                        scene.add(model);
                    }, undefined, (err) => {
                        console.error('模型加载失败:', err);
                        alert('模型加载失败，请检查文件。');
                    });
                } else {
                    const geometry = new THREE.BoxGeometry();
                    const material = new THREE.MeshStandardMaterial({ color: 0x3b82f6 });
                    scene.add(new THREE.Mesh(geometry, material));
                }

                const animate = () => { requestAnimationFrame(animate); renderer.render(scene, camera); };
                animate();
                return () => {
                    if (mountRef.current && renderer.domElement.parentNode) {
                        mountRef.current.removeChild(renderer.domElement);
                    }
                    renderer.dispose();
                };
            }, [modelUrl]);
            return <div ref={mountRef} className="w-full h-full" />;
        };

        const App = () => {
            const [isLoggedIn, setIsLoggedIn] = useState(false);
            const [userRole, setUserRole] = useState('');
            const [assets, setAssets] = useState([]);
            const [showUpload, setShowUpload] = useState(false);
            const [newAsset, setNewAsset] = useState({ title: '', type: 'model', category: 'Characters', url: '' });
            const [previewAsset, setPreviewAsset] = useState(null);
            const [loginForm, setLoginForm] = useState({ role: 'admin', password: '' });
            const [loginError, setLoginError] = useState('');

            useEffect(() => { if (isLoggedIn) loadAssets(); }, [isLoggedIn]);
            useEffect(() => { if (window.lucide) window.lucide.createIcons(); }, [assets, isLoggedIn]);

            const loadAssets = async () => {
                if (window.electronAPI) {
                    const data = await window.electronAPI.getAssets();
                    setAssets(data);
                }
            };

            const handleLogin = (e) => {
                e.preventDefault();
                const { role, password } = loginForm;
                let valid = false;
                if (role === 'admin' && password === 'admin123') {
                    valid = true;
                } else if (role === 'user' && password === 'user456') {
                    valid = true;
                }

                if (valid) {
                    setIsLoggedIn(true);
                    setUserRole(role);
                    setLoginError('');
                } else {
                    setLoginError('❌ 密码错误，请重试');
                }
            };

            const handleSelectFile = async () => {
                if (window.electronAPI) {
                    const filePath = await window.electronAPI.selectFile();
                    if (filePath) {
                        const internalName = await window.electronAPI.importFile(filePath);
                        const type = ['.glb','.gltf'].some(ext => filePath.toLowerCase().endsWith(ext)) ? 'model' : 'texture';
                        setNewAsset({ ...newAsset, url: internalName, type: type });
                    }
                }
            };

            const handleUpload = async (e) => {
                e.preventDefault();
                if (!newAsset.title || !newAsset.url) return;
                if (window.electronAPI) {
                    await window.electronAPI.addAsset(newAsset);
                    setShowUpload(false);
                    setNewAsset({ title: '', type: 'model', category: 'Characters', url: '' });
                    loadAssets();
                }
            };

            const handleDelete = async (id) => {
                if(confirm('确定删除此资源？')) {
                    if (window.electronAPI) {
                        await window.electronAPI.deleteAsset(id);
                        loadAssets();
                    }
                }
            };

            const handleDownload = (url, title) => {
                const link = document.createElement('a');
                link.href = 'asset://' + encodeURIComponent(url);
                link.download = title + pathExtension(url);
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            };

            const pathExtension = (filename) => {
                return filename.substring(filename.lastIndexOf('.'));
            };

            if (!isLoggedIn) {
                return (
                    <div className="min-h-screen flex items-center justify-center bg-slate-900">
                        <div className="glass-panel p-8 rounded-xl space-y-6 w-96">
                            <h1 className="text-2xl text-white font-bold text-center">3D 资源库</h1>
                            <form onSubmit={handleLogin} className="space-y-4">
                                <div>
                                    <label className="block text-sm mb-1">身份</label>
                                    <select 
                                        value={loginForm.role}
                                        onChange={(e) => setLoginForm({...loginForm, role: e.target.value})}
                                        className="w-full bg-slate-800 p-2 rounded border border-slate-700 text-white"
                                    >
                                        <option value="admin">管理员</option>
                                        <option value="user">普通用户</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm mb-1">密码</label>
                                    <input
                                        type="password"
                                        value={loginForm.password}
                                        onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                                        className="w-full bg-slate-800 p-2 rounded border border-slate-700 text-white"
                                        placeholder="请输入密码"
                                    />
                                </div>
                                {loginError && <p className="text-red-400 text-sm">{loginError}</p>}
                                <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 py-2 rounded text-white font-medium">
                                    登录
                                </button>
                            </form>
                            <div className="text-xs text-slate-500 mt-4 text-center">
                                管理员密码：admin123<br/>
                                普通用户密码：user456
                            </div>
                        </div>
                    </div>
                );
            }

            return (
                <div className="flex h-screen bg-slate-900 text-slate-200">
                    <main className="flex-1 flex flex-col p-6">
                        <div className="flex justify-between mb-6 items-center">
                            <div>
                                <h1 className="text-2xl font-bold">我的资源库</h1>
                                <p className="text-sm text-slate-400">当前身份：{userRole === 'admin' ? '管理员' : '普通用户'}</p>
                            </div>
                            {userRole === 'admin' && (
                                <button onClick={()=>setShowUpload(true)} className="bg-blue-600 px-4 py-2 rounded text-white flex gap-2">
                                    <i data-lucide="plus"></i> 添加资源
                                </button>
                            )}
                        </div>

                        {assets.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center text-slate-500">
                                暂无资源
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 gap-6 overflow-y-auto flex-1">
                                {assets.map(asset => (
                                    <div key={asset.id} className="bg-slate-800 rounded-xl overflow-hidden border border-slate-700 flex flex-col">
                                        <div className="aspect-video bg-black/50 relative group">
                                            <div className="w-full h-full flex items-center justify-center">
                                                {asset.type === 'model' ? 
                                                    <i data-lucide="box" className="w-12 h-12 text-slate-600"/> : 
                                                    <img src={'asset://' + encodeURIComponent(asset.url)} className="w-full h-full object-cover"/>
                                                }
                                            </div>
                                            <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button 
                                                    onClick={()=>setPreviewAsset(asset)} 
                                                    className="p-2 bg-white/20 rounded-full text-white"
                                                    title="预览"
                                                >
                                                    <i data-lucide="eye"></i>
                                                </button>
                                                <button 
                                                    onClick={() => handleDownload(asset.url, asset.title)}
                                                    className="p-2 bg-green-500/20 text-green-400 rounded-full"
                                                    title="下载"
                                                >
                                                    <i data-lucide="download"></i>
                                                </button>
                                                {userRole === 'admin' && (
                                                    <button 
                                                        onClick={()=>handleDelete(asset.id)} 
                                                        className="p-2 bg-red-500/20 text-red-400 rounded-full"
                                                        title="删除"
                                                    >
                                                        <i data-lucide="trash-2"></i>
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <div className="p-4">
                                            <h3 className="font-bold">{asset.title}</h3>
                                            <p className="text-xs text-slate-500 break-all">{asset.category}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </main>

                    {/* 上传弹窗 */}
                    {showUpload && (
                        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
                            <form onSubmit={handleUpload} className="bg-slate-800 p-6 rounded-xl w-96 space-y-4">
                                <h3 className="text-lg font-bold">添加本地资源</h3>
                                <input 
                                    className="w-full bg-slate-900 p-2 rounded border border-slate-700 text-white" 
                                    placeholder="资源名称" 
                                    value={newAsset.title} 
                                    onChange={e=>setNewAsset({...newAsset, title: e.target.value})} 
                                    required 
                                />
                                <div className="flex gap-2">
                                    <input 
                                        className="flex-1 bg-slate-900 p-2 rounded border border-slate-700 text-xs text-white" 
                                        placeholder="文件已导入" 
                                        value={newAsset.url} 
                                        readOnly 
                                    />
                                    <button 
                                        type="button" 
                                        onClick={handleSelectFile} 
                                        className="bg-slate-700 px-3 rounded text-sm"
                                    >
                                        选择
                                    </button>
                                </div>
                                <div className="flex justify-end gap-2">
                                    <button 
                                        type="button" 
                                        onClick={()=>setShowUpload(false)} 
                                        className="text-slate-400"
                                    >
                                        取消
                                    </button>
                                    <button 
                                        type="submit" 
                                        className="bg-blue-600 px-4 py-2 rounded text-white"
                                        disabled={!newAsset.url}
                                    >
                                        保存
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}
                    
                    {/* 预览弹窗 */}
                    {previewAsset && (
                        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50">
                            <button 
                                onClick={()=>setPreviewAsset(null)} 
                                className="absolute top-4 right-4 text-white text-2xl"
                            >
                                <i data-lucide="x"></i>
                            </button>
                            <div className="w-3/4 h-3/4 bg-slate-900 rounded-xl overflow-hidden">
                                {previewAsset.type === 'model' ? 
                                    <ThreeViewer modelUrl={previewAsset.url} /> : 
                                    <img src={'asset://' + encodeURIComponent(previewAsset.url)} className="w-full h-full object-contain"/>
                                }
                            </div>
                        </div>
                    )}
                </div>
            );
        };

        const root = ReactDOM.createRoot(document.getElementById('root'));
        root.render(<App />);
    </script>
</body>
</html>`;

// ===== 写入文件 =====
console.log('🚀 正在生成带密码验证的全新资源库...');

try {
    fs.writeFileSync('package.json', packageJson, 'utf8');
    console.log('✅ package.json 已创建');

    fs.writeFileSync('main.js', mainJs, 'utf8');
    console.log('✅ main.js 已创建');

    fs.writeFileSync('preload.js', preloadJs, 'utf8');
    console.log('✅ preload.js 已创建');

    fs.writeFileSync('index.html', indexHtml, 'utf8');
    console.log('✅ index.html 已创建');

    console.log('\n🎉 所有文件生成成功！');
    console.log('👉 请运行：');
    console.log('   npm install');
    console.log('   npm start');
    console.log('\n🔐 登录信息：');
    console.log('   • 管理员账号：admin123');
    console.log('   • 普通用户账号：user456');
    console.log('🗑️  首次运行已自动清空旧数据，确保是全新系统！');
} catch (err) {
    console.error('❌ 出错了：', err.message);
}