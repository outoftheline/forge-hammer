/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Licensed under AGPL - see LICENSE.md for details.
 */

if (typeof globalThis.FH == 'undefined') {
    globalThis.FH = {}
    FH.Storage = {
        getItem: (id) => {
            let data = localStorage.getItem('Hammer.' + id);
            if (data) return data;
            data = localStorage.getItem(id);
            if (data) localStorage.setItem('Hammer.' + id, data);
            return data;
        },
        setItem: (id,value) => {
            localStorage.setItem('Hammer.' + id, value)
        },
        removeItem: (id) => {
            localStorage.removeItem('Hammer.'+ id)
            localStorage.removeItem(id)
        }
    };

    FH.proxy = (function () {
        const requestInfoHolder = new WeakMap();
        function getRequestData(xhr) {
            let data = requestInfoHolder.get(xhr);
            if (data != null) return data;

            data = { url: null, method: null, postData: null };
            requestInfoHolder.set(xhr, data);
            return data;
        }

        let proxyEnabled = true;
        let xhrQueue = [];

        // ###########################################
        // ################# XHR-Proxy ###############
        // ###########################################

        const XHR = XMLHttpRequest.prototype,
            open = XHR.open,
            send = XHR.send;

        /**
         * @param {string} method
         * @param {string} url
         */
        XHR.open = function (method, url) {
            if (proxyEnabled) {
                const data = getRequestData(this);
                data.method = method;
                data.url = url;
            }
            // @ts-ignore
            return open.apply(this, arguments);
        };

        /**
         * @this {XHR}
         */
        function xhrOnLoadHandler() {
            if (!proxyEnabled) return;

            if (xhrQueue) {
                xhrQueue.push(this);
                return;
            }
            xhrOnLoadHandlerExec.call(this);
        }

        function xhrOnLoadHandlerExec() {
            const requestData = getRequestData(this);
            const url = requestData.url;
            const postData = requestData.postData;

            // handle raw request handlers
            for (let callback of FH.proxy._getProxyRaw()) {
                try {
                    callback(this, requestData);
                } catch (e) {
                    console.error(e);
                }
            }

            // handle metadata request handlers
            const metadataIndex = url.indexOf("metadata?id=");

            if (metadataIndex > -1) {
                const metaURLend = metadataIndex + "metadata?id=".length,
                    metaArray = url.substring(metaURLend).split('-', 2),
                    meta = metaArray[0];

                FH.Main.MetaIds[meta] = metaArray[1];

                const metaHandler = FH.proxy._getMetaMap()[meta];

                if (metaHandler) {
                    for (let callback of metaHandler) {
                        try {
                            callback(this, postData);
                        } catch (e) {
                            console.error(e);
                        }
                    }
                }
            }

            // nur die jSON mit den Daten abfangen
            if (url.indexOf("game/json?h=") > -1) {
                let d = /** @type {FoE_NETWORK_TYPE[]} */(JSON.parse(this.responseText));

                try {
                    let requestData = JSON.parse(new TextDecoder().decode(postData));
                    if (requestData.map(x=>x.requestClass + "." + x.requestMethod).includes("StartupService.getData")) {
                        let i = d.findIndex(x=> x.requestClass + "." + x.requestMethod == 'StartupService.getData'),
                            j = d.findIndex(x=> x.requestClass + "." + x.requestMethod == 'StaticDataService.getMetadata');
                        // StartupService als zweites behandeln
                        let sus = d.splice(i, 1);
                        d.unshift(...sus);
                        j = i > j ? j + 1 : j;
                        // StaticDataService als erstes behandeln
                        let sds = d.splice(j, 1);
                        d.unshift(...sds);
                    }
                    for (let entry of d) {
                        FH.proxy._addToHistory(entry);
                        FH.proxy._proxyAction(entry.requestClass, entry.requestMethod, entry, requestData);
                    }
                } catch (e) {
                    console.log('Can\'t parse postData: ', postData, e);
                }

            }
        }

        function xhrOnSend(data) {
            if (!proxyEnabled) return;
            if (!data) return;
            try {
                
                let posts = [];

                if (typeof data === 'object' && data instanceof ArrayBuffer) {
                    if (data.bytes[0] === 31 && data.bytes[1] === 139 && data.bytes[2] === 8) {
                        // gzipped, ignore
                        return
                    } else {
                        // try plaintext
                        posts = JSON.parse(new TextDecoder().decode(data));
                    }
                } else if (typeof data === 'object' && data instanceof Uint8Array) {
                    if (data[0] === 31 && data[1] === 139 && data[2] === 8) {
                        // gzipped, ignore
                        return
                    } else {
                        // try plaintext
                        posts = JSON.parse(new TextDecoder().decode(data));
                    }
                } else
                    posts = JSON.parse(data);

                if (!(posts instanceof Array)) {
                    // ignore (probably) game-unrelated request
                    return;
                }

                for (let post of posts) {
                    if (!post || !post.requestClass || !post.requestMethod || !post.requestData) return;
                    FH.proxy._proxyRequestAction(post.requestClass, post.requestMethod, post);
                }
            } catch (e) {
                console.log('Can\'t parse postData: ', data, e);
            }
        }

        XHR.send = function (postData) {
            if (proxyEnabled) {
                const data = getRequestData(this);
                data.postData = postData;
                xhrOnSend(postData);
                this.addEventListener('load', xhrOnLoadHandler, { capture: false, passive: true });
            }

            // @ts-ignore
            return send.apply(this, arguments);
        };

        // Public API für Queue-Verarbeitung
        return {
            _setXhrQueue: (queue) => { xhrQueue = queue; },
            _getXhrQueue: () => xhrQueue,
            _setProxyEnabled: (enabled) => { proxyEnabled = enabled; },
            _getProxyEnabled: () => proxyEnabled,
            _xhrOnLoadHandlerExec: xhrOnLoadHandlerExec
        };
    })();
    //extend FH.proxy with utility functions
    Object.assign(globalThis.FH.proxy, (function () {
        const proxyMap = {};
        const proxyRequestsMap = {};
        const proxyMetaMap = {};
        let proxyRaw = [];
        const wsHandlerMap = {};
        let wsRawHandler = [];
        let history = {JSON:[], JSONfull:[],WS:[]};
        let wsQueue = [];
        let proxyEnabled = true;

        const observedWebsockets = new WeakSet();
        const oldWSSend = WebSocket.prototype.send;

        // ###########################################
        // ############## Websocket-Proxy ############
        // ###########################################

        function _proxyWsAction(service, method, data) {
            const map = wsHandlerMap[service];
            if (!map) return;
            const list = map[method];
            if (!list) return;
            for (let callback of list) {
                try {
                    callback(data);
                } catch (e) {
                    console.error(e);
                }
            }
        }

        function proxyWsAction(service, method, data) {
            _proxyWsAction(service, method, data);
            _proxyWsAction('all', method, data);
            _proxyWsAction(service, 'all', data);
            _proxyWsAction('all', 'all', data);
        }

        function wsMessageHandler(evt) {
            FH.proxy._addWShistory(evt);
            if (wsQueue) {
                wsQueue.push(evt);
                return;
            }
            wsMessageHandlerExec(evt);
        }

        function wsMessageHandlerExec(evt) {
            try {
                if (evt.data === 'PONG') return;
                /** @type {FoE_NETWORK_TYPE[]|FoE_NETWORK_TYPE} */
                const data = JSON.parse(evt.data);

                for (let callback of wsRawHandler) {
                    try {
                        callback(data);
                    } catch (e) {
                        console.error(e);
                    }
                }

                if (data instanceof Array) {
                    for (let entry of data) {
                        proxyWsAction(entry.requestClass, entry.requestMethod, entry);
                    }
                } else if (data.__class__ === "ServerResponse") {
                    proxyWsAction(data.requestClass, data.requestMethod, data);
                }
            } catch (e) {
                console.error(e);
            }
        }

        WebSocket.prototype.send = function (data) {
            oldWSSend.call(this, data);
            if (proxyEnabled && !observedWebsockets.has(this)) {
                observedWebsockets.add(this);
                this.addEventListener('message', wsMessageHandler, { capture: false, passive: true });
            }
        };

        // ###########################################
        // ############### XHR-Utility ###############
        // ###########################################

        function _proxyAction(service, method, data, postData) {
            const map = proxyMap[service];
            if (!map) return;
            const list = map[method];
            if (!list) return;
            for (let callback of list) {
                try {
                    callback(data, postData);
                } catch (e) {
                    console.error(e);
                }
            }
        }

        function proxyAction(service, method, data, postData) {
            let filteredPostData = postData.filter(r => r && r.requestId && data && data.requestId && r.requestId === data.requestId);
            _proxyAction(service, method, data, filteredPostData);
            _proxyAction('all', method, data, filteredPostData);
            _proxyAction(service, 'all', data, filteredPostData);
            _proxyAction('all', 'all', data, filteredPostData);
        }

        function _proxyRequestAction(service, method, postData) {
            const map = proxyRequestsMap[service];
            if (!map) return;
            const list = map[method];
            if (!list) return;
            for (let callback of list) {
                try {
                    callback(postData);
                } catch (e) {
                    console.error(e);
                }
            }
        }

        function proxyRequestAction(service, method, postData) {
            _proxyRequestAction(service, method, postData);
            _proxyRequestAction('all', method, postData);
            _proxyRequestAction(service, 'all', postData);
            _proxyRequestAction('all', 'all', postData);
        }

        window.addEventListener('forgehammer#loaded', () => {
            while (FH.proxy._getXhrQueue() && FH.proxy._getXhrQueue().length > 0) {
                let xhrRequest = FH.proxy._getXhrQueue().shift();
                FH.proxy._xhrOnLoadHandlerExec.call(xhrRequest);
            }
            FH.proxy._setXhrQueue(null);

            while (wsQueue.length > 0) {
                let wsMessage = wsQueue.shift();
                wsMessageHandlerExec(wsMessage);
            }
            wsQueue = null;
        }, { capture: false, once: true, passive: true });

        window.addEventListener('forgehammer#error-loading', () => {
            FH.proxy._setXhrQueue(null);
            wsQueue = null;
            proxyEnabled = false;
            FH.proxy._setProxyEnabled(false);
        }, { capture: false, once: true, passive: true });

        return {
            getHistory: function () {
                return history;
            },

            addHandler: function (service, method, callback) {
                if (method === undefined) {
                    callback = service;
                    service = method = 'all';
                } else if (callback === undefined) {
                    callback = method;
                    method = 'all';
                }

                let map = proxyMap[service];
                if (!map) {
                    proxyMap[service] = map = {};
                }
                let list = map[method];
                if (!list) {
                    map[method] = list = [];
                }
                if (list.indexOf(callback) !== -1) {
                    return;
                }
                list.push(callback);
            },

            removeHandler: function (service, method, callback) {
                if (method === undefined) {
                    callback = service;
                    service = method = 'all';
                } else if (callback === undefined) {
                    callback = method;
                    method = 'all';
                }

                let map = proxyMap[service];
                if (!map) return;
                let list = map[method];
                if (!list) return;
                map[method] = list.filter(c => c !== callback);
            },

            addMetaHandler: function (meta, callback) {
                let list = proxyMetaMap[meta];
                if (!list) {
                    proxyMetaMap[meta] = list = [];
                }
                if (list.indexOf(callback) !== -1) {
                    return;
                }
                list.push(callback);
            },

            removeMetaHandler: function (meta, callback) {
                let list = proxyMetaMap[meta];
                if (!list) return;
                proxyMetaMap[meta] = list.filter(c => c !== callback);
            },

            addRawHandler: function (callback) {
                if (proxyRaw.indexOf(callback) !== -1) {
                    return;
                }
                proxyRaw.push(callback);
            },

            removeRawHandler: function (callback) {
                proxyRaw = proxyRaw.filter(c => c !== callback);
            },

            addWsHandler: function (service, method, callback) {
                if (method === undefined) {
                    callback = service;
                    service = method = 'all';
                } else if (callback === undefined) {
                    callback = method;
                    method = 'all';
                }

                let map = wsHandlerMap[service];
                if (!map) {
                    wsHandlerMap[service] = map = {};
                }
                let list = map[method];
                if (!list) {
                    map[method] = list = [];
                }
                if (list.indexOf(callback) !== -1) {
                    return;
                }
                list.push(callback);
            },

            removeWsHandler: function (service, method, callback) {
                if (method === undefined) {
                    callback = service;
                    service = method = 'all';
                } else if (callback === undefined) {
                    callback = method;
                    method = 'all';
                }

                let map = wsHandlerMap[service];
                if (!map) return;
                let list = map[method];
                if (!list) return;
                map[method] = list.filter(c => c !== callback);
            },

            addCustomHandler: function (method, callback) {
                this.addWsHandler('FoeHelperService', method, callback);
            },

            removeCustomHandler: function (method, callback) {
                this.removeWsHandler('FoeHelperService', method, callback);
            },

            addRawWsHandler: function (callback) {
                if (wsRawHandler.indexOf(callback) !== -1) {
                    return;
                }
                wsRawHandler.push(callback);
            },

            removeRawWsHandler: function (callback) {
                wsRawHandler = wsRawHandler.filter(c => c !== callback);
            },

            triggerCustomHandler: function (method, data = null) {
                _proxyWsAction('FoeHelperService', method, data);
            },

            addRequestHandler: function (service, method, callback) {
                if (method === undefined) {
                    callback = service;
                    service = method = 'all';
                } else if (callback === undefined) {
                    callback = method;
                    method = 'all';
                }

                let map = proxyRequestsMap[service];
                if (!map) {
                    proxyRequestsMap[service] = map = {};
                }
                let list = map[method];
                if (!list) {
                    map[method] = list = [];
                }
                if (list.indexOf(callback) !== -1) {
                    return;
                }
                list.push(callback);
            },

            removeRequestHandler: function (service, method, callback) {
                if (method === undefined) {
                    callback = service;
                    service = method = 'all';
                } else if (callback === undefined) {
                    callback = method;
                    method = 'all';
                }

                let map = proxyRequestsMap[service];
                if (!map) return;
                let list = map[method];
                if (!list) return;
                map[method] = list.filter(c => c !== callback);
            },

            // Interne Methoden
            _getProxyMap: () => proxyMap,
            _getMetaMap: () => proxyMetaMap,
            _getProxyRaw: () => proxyRaw,
            _getProxyRequestsMap: () => proxyRequestsMap,
            _proxyAction: proxyAction,
            _proxyRequestAction: proxyRequestAction,
            _addToHistory: (entry) => { 
                history.JSON.push(entry.requestClass + '.' + entry.requestMethod); 
                history.JSONfull.push(entry); 
                if (history.JSONfull.length > 15) {
                    history.JSONfull.shift();
                }
            },
            _addWShistory: (entry) => {
                if (['PONG','PING'].includes(entry.data)) return;
                history.WS.push(JSON.parse(entry.data));
                if (history.WS.length > 50) {
                    history.WS.shift();
                }
            }
        };
    })());

    // The game's objects can't be reached from the page, so these setters catch them when their constructor assigns a field only that class uses.
    FH.game = { isoScenes: [], windowViews: [], constructionMenus: [], dragModes: [] };
    let catchGameObjects = (field, list, test, keep = 5) => {
        Object.defineProperty(Object.prototype, field, {
            configurable: true,
            set(value) {
                Object.defineProperty(this, field, { value, writable: true, enumerable: true, configurable: true });
                if (!test(this)) return;
                list.push(this);
                if (list.length > keep) list.shift();
            }
        });
    };
    catchGameObjects('_cameraInitialized', FH.game.isoScenes, o => typeof o.isoToScreen === 'function');
    catchGameObjects('_stashedWindows', FH.game.windowViews, o => typeof o.hasOpenWindow === 'function');
    catchGameObjects('_tabInitialized', FH.game.constructionMenus, o => typeof o.getBounds === 'function');
    catchGameObjects('_prevTileCoord', FH.game.dragModes, o => typeof o.handleTileOver === 'function', 30);
}