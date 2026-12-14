'use strict';

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('eightbleepDesktop', {
  isDesktop: true,
  platform: process.platform
});
