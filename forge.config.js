module.exports = {
  packagerConfig: {
    asar: true,
    icon: process.platform === 'win32' ? './icon.ico' : './icon.icns',
    name: 'CB Asset Library',
    executableName: 'cbassetlibrary'
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {
        name: 'cbassetlibrary',
        iconUrl: 'https://raw.githubusercontent.com/zony9420-code/cbassetlibrary/main/icon.ico',
        setupIcon: './icon.ico'
      }
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['win32', 'darwin']
    },
    {
      name: '@electron-forge/maker-dmg',
      config: {
        format: 'ULMO'
      }
    }
  ],
  plugins: [
    {
      name: '@electron-forge/plugin-auto-unpack-natives',
      config: {}
    }
  ]
};