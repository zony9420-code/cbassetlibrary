module.exports = {
  packagerConfig: {
    asar: true,
    executableName: 'CBAssetLibrary'
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-dmg',
      config: {
        format: 'ULMO',
        name: 'CB Asset Library'
      }
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['darwin']
    }
  ]
};
