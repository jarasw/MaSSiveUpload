// Puente seguro entre la interfaz y el proceso principal.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('msu', {
  isDesktop: true,
  store: {
    get: (key) => ipcRenderer.invoke('store:get', key),
    set: (key, value) => ipcRenderer.invoke('store:set', key, value),
  },
  sys: {
    version: () => ipcRenderer.invoke('sys:version'),
    update: {
      status: () => ipcRenderer.invoke('update:status'),
      check: () => ipcRenderer.invoke('update:check'),
      install: () => ipcRenderer.invoke('update:install'),
      setEnabled: (on) => ipcRenderer.invoke('update:setEnabled', on),
      onStatus: (cb) => { const h = (_e, st) => cb(st); ipcRenderer.on('update:status', h); return () => ipcRenderer.removeListener('update:status', h); },
    },
    openExternal: (url) => ipcRenderer.invoke('sys:openExternal', url),
    copy: (text) => ipcRenderer.invoke('sys:copy', text),
    showInFolder: (p) => ipcRenderer.invoke('sys:showInFolder', p),
    pickFiles: (opts) => ipcRenderer.invoke('sys:pickFiles', opts),
    fileExists: (p) => ipcRenderer.invoke('sys:fileExists', p),
    exportPackage: (payload) => ipcRenderer.invoke('sys:exportPackage', payload),
    saveImage: (dataUrl, name) => ipcRenderer.invoke('sys:saveImage', dataUrl, name),
    exportPdf: (html, name) => ipcRenderer.invoke('sys:exportPdf', html, name),
    getAutoStart: () => ipcRenderer.invoke('sys:getAutoStart'),
    setAutoStart: (on) => ipcRenderer.invoke('sys:setAutoStart', on),
    focus: () => ipcRenderer.invoke('sys:focus'),
    pathForFile: (file) => {
      try { return webUtils.getPathForFile(file) || null; } catch { return null; }
    },
  },
  claude: {
    status: () => ipcRenderer.invoke('claude:status'),
    ask: (req) => ipcRenderer.invoke('claude:ask', req),
    cancel: (id) => ipcRenderer.invoke('claude:cancel', id),
    setPath: (p) => ipcRenderer.invoke('claude:setPath', p),
    onEvent: (cb) => {
      const fn = (_e, evt) => cb(evt);
      ipcRenderer.on('claude:event', fn);
      return () => ipcRenderer.removeListener('claude:event', fn);
    },
  },
  ai: {
    config: () => ipcRenderer.invoke('ai:config'),
    setConfig: (patch) => ipcRenderer.invoke('ai:setConfig', patch),
    statusOf: (p) => ipcRenderer.invoke('ai:statusOf', p),
    detect: () => ipcRenderer.invoke('ai:detect'),
    models: (p) => ipcRenderer.invoke('ai:models', p),
    test: (p) => ipcRenderer.invoke('ai:test', p),
    login: (p) => ipcRenderer.invoke('ai:login', p),
  },
  accounts: {
    list: (projectId) => ipcRenderer.invoke('accounts:list', projectId),
    setCredentials: (projectId, id, creds) => ipcRenderer.invoke('accounts:setCredentials', projectId, id, creds),
    connect: (projectId, id) => ipcRenderer.invoke('accounts:connect', projectId, id),
    disconnect: (projectId, id) => ipcRenderer.invoke('accounts:disconnect', projectId, id),
  },
  publish: {
    run: (req) => ipcRenderer.invoke('publish:run', req),
    onProgress: (cb) => {
      const fn = (_e, p) => cb(p);
      ipcRenderer.on('publish:progress', fn);
      return () => ipcRenderer.removeListener('publish:progress', fn);
    },
  },
  feeds: {
    youtube: (handle) => ipcRenderer.invoke('feeds:youtube', handle),
    profile: (projectId, platform, handle) => ipcRenderer.invoke('feeds:profile', projectId, platform, handle),
  },
  listen: {
    search: (source, query, opts) => ipcRenderer.invoke('listen:search', source, query, opts),
  },
  guided: {
    open: (job) => ipcRenderer.invoke('guided:open', job),
    close: (projectId, postId, platform) => ipcRenderer.invoke('guided:close', projectId, postId, platform),
    page: (projectId, platform, url, label, projectName) => ipcRenderer.invoke('guided:page', projectId, platform, url, label, projectName),
    openInBrowser: (platform, job) => ipcRenderer.invoke('guided:openInBrowser', platform, job),
    clearSession: (projectId, platform) => ipcRenderer.invoke('guided:clearSession', projectId, platform),
    sessions: (projectId) => ipcRenderer.invoke('guided:sessions', projectId),
    login: (projectId, platform, projectName) => ipcRenderer.invoke('guided:login', projectId, platform, projectName),
    legacyOwner: () => ipcRenderer.invoke('guided:legacyOwner'),
    moveLegacy: (projectId) => ipcRenderer.invoke('guided:moveLegacy', projectId),
    forgetProject: (projectId) => ipcRenderer.invoke('guided:forgetProject', projectId),
    onStatus: (cb) => {
      const fn = (_e, s) => cb(s);
      ipcRenderer.on('guided:status', fn);
      return () => ipcRenderer.removeListener('guided:status', fn);
    },
  },
  backups: {
    status: () => ipcRenderer.invoke('backups:status'),
    list: () => ipcRenderer.invoke('backups:list'),
    create: (reason) => ipcRenderer.invoke('backups:create', reason),
    openFolder: () => ipcRenderer.invoke('backups:openFolder'),
    chooseExtra: () => ipcRenderer.invoke('backups:chooseExtra'),
    clearExtra: () => ipcRenderer.invoke('backups:clearExtra'),
    exportTo: () => ipcRenderer.invoke('backups:export'),
    pickFile: () => ipcRenderer.invoke('backups:pickFile'),
    restore: (nameOrFile) => ipcRenderer.invoke('backups:restore', nameOrFile),
  },
  onSchedulerTick: (cb) => {
    const fn = (_e, t) => cb(t);
    ipcRenderer.on('scheduler:tick', fn);
    return () => ipcRenderer.removeListener('scheduler:tick', fn);
  },
});
