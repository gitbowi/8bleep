'use strict';

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('bleepforgeDesktop', {
  isDesktop: true,
  platform: process.platform
});
